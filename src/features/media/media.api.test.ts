import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/media/route";
import { DELETE } from "@/app/api/v1/media/[id]/route";
import {
  createTestTree,
  createTestUser,
  authedGet,
} from "@/test/auth-helper";
import { sha256 } from "@/lib/domain/media/media";

let token = "";
let userId = "";

function uploadRequest(url: string, body: FormData): NextRequest {
  // Le NextRequest attend un body ; on passe la FormData directement.
  return new NextRequest(url, { method: "POST", body });
}

async function makeForm(treeId: string, personId?: string) {
  const form = new FormData();
  form.set("treeId", treeId);
  if (personId) form.set("personId", personId);
  form.set(
    "file",
    new File(["contenu-test"], "photo.jpg", { type: "image/jpeg" }),
  );
  return form;
}

describe("API v1 — media", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.media.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("uploade un média avec checksum et le rattache à une personne", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const form = await makeForm(tree.id, person.id);
    const request = uploadRequest("http://localhost/api/v1/media", form);
    request.cookies.set("genio_session", token);

    const response = await POST(request);
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      media: {
        filename: string;
        mimeType: string;
        type: string;
        checksum: string;
        size: number;
        personId: string;
      };
    };
    expect(body.media.filename).toBe("photo.jpg");
    expect(body.media.type).toBe("PHOTO");
    expect(body.media.personId).toBe(person.id);
    expect(body.media.checksum).toBe(
      sha256(new TextEncoder().encode("contenu-test")),
    );
    expect(body.media.size).toBe("contenu-test".length);
  });

  it("liste les médias d'une personne", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.media.create({
      data: {
        treeId: tree.id,
        personId: person.id,
        type: "PHOTO",
        filename: "p.jpg",
        mimeType: "image/jpeg",
        size: 10,
        checksum: "abc",
        storageReference: "ref",
      },
    });

    const response = await GET(
      authedGet(
        `http://localhost/api/v1/media?treeId=${tree.id}&personId=${person.id}`,
        token,
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { media: unknown[] };
    expect(body.media).toHaveLength(1);
  });

  it("supprime un média et refuse l'accès au fichier après", async () => {
    const tree = await createTestTree(userId);
    const media = await prisma.media.create({
      data: {
        treeId: tree.id,
        type: "PDF",
        filename: "doc.pdf",
        mimeType: "application/pdf",
        size: 5,
        checksum: "abc",
        storageReference: "test-ref",
      },
    });

    const deleted = await DELETE(
      authedGet("http://localhost/api/v1/media/" + media.id, token),
      { params: Promise.resolve({ id: media.id }) },
    );
    expect(deleted.status).toBe(200);
    expect(await prisma.media.count()).toBe(0);
  });

  it("efface la photo de profil d'une personne quand le média correspondant est supprimé", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["Martin"], displayForm: "Jean Martin", normalized: "jean martin" },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const media = await prisma.media.create({
      data: {
        treeId: tree.id,
        personId: person.id,
        type: "PHOTO",
        filename: "photo.jpg",
        mimeType: "image/jpeg",
        size: 5,
        checksum: "abc",
        storageReference: "test-ref-portrait",
      },
    });
    await prisma.person.update({ where: { id: person.id }, data: { portraitMediaId: media.id } });

    await DELETE(
      authedGet("http://localhost/api/v1/media/" + media.id, token),
      { params: Promise.resolve({ id: media.id }) },
    );

    const updated = await prisma.person.findUnique({ where: { id: person.id } });
    expect(updated?.portraitMediaId).toBeNull();
  });

  it("exige l'authentification", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/v1/media?treeId=x"),
    );
    expect(response.status).toBe(401);
  });
});