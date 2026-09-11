import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { POST as register, PATCH as login, DELETE as logout } from "@/app/api/v1/auth/route";
import { GET as listTrees } from "@/app/api/v1/trees/route";
import { POST as createPerson } from "@/app/api/v1/persons/route";
import {
  createTestTree,
  createTestUser,
  authedRequest,
  authedGet,
} from "@/test/auth-helper";

describe("API v1 — auth", () => {
  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  afterEach(async () => {
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("inscrit un utilisateur et crée une session", async () => {
    const response = await register(
      authedRequest("http://localhost/api/v1/auth", "ignored", {
        email: "nouveau@example.com",
        password: "motdepasse123",
        displayName: "Nouveau",
      }),
    );
    expect(response.status).toBe(201);
    const setCookie = response.headers.get("set-cookie");
    expect(setCookie).toContain("genio_session=");

    const body = (await response.json()) as {
      user: { email: string; displayName: string };
    };
    expect(body.user.email).toBe("nouveau@example.com");
    expect(body.user.displayName).toBe("Nouveau");

    const stored = await prisma.user.findUnique({
      where: { email: "nouveau@example.com" },
    });
    expect(stored?.passwordHash).not.toContain("motdepasse123");
  });

  it("rejette un e-mail invalide ou un mot de passe court", async () => {
    const badEmail = await register(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "pas-un-email",
        password: "motdepasse123",
      }),
    );
    expect(badEmail.status).toBe(400);

    const shortPassword = await register(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "ok@example.com",
        password: "court",
      }),
    );
    expect(shortPassword.status).toBe(400);
  });

  it("rejette un e-mail déjà utilisé", async () => {
    await createTestUser("deja@example.com");
    const response = await register(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "deja@example.com",
        password: "motdepasse123",
      }),
    );
    expect(response.status).toBe(409);
  });

  it("connecte un utilisateur existant", async () => {
    const { user } = await createTestUser("connecte@example.com");
    // reset du mot de passe pour connaître la valeur
    const { hashPassword } = await import("@/lib/security/password");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword("secret-123") },
    });

    const response = await login(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "connecte@example.com",
        password: "secret-123",
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("genio_session=");
  });

  it("crée une session longue avec remember=true (30 jours)", async () => {
    const { user } = await createTestUser("remember@example.com");
    const { hashPassword } = await import("@/lib/security/password");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword("secret-123") },
    });

    const response = await login(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "remember@example.com",
        password: "secret-123",
        remember: true,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=2592000");

    const session = await prisma.session.findFirst({ orderBy: { createdAt: "desc" } });
    const ttlMs = session!.expiresAt.getTime() - session!.createdAt.getTime();
    expect(ttlMs).toBeGreaterThan(29 * 24 * 3600 * 1000);
  });

  it("crée une session courte avec remember=false (24 heures)", async () => {
    const { user } = await createTestUser("noremember@example.com");
    const { hashPassword } = await import("@/lib/security/password");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword("secret-123") },
    });

    const response = await login(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "noremember@example.com",
        password: "secret-123",
        remember: false,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=86400");

    const session = await prisma.session.findFirst({ orderBy: { createdAt: "desc" } });
    const ttlMs = session!.expiresAt.getTime() - session!.createdAt.getTime();
    expect(ttlMs).toBeLessThanOrEqual(24 * 3600 * 1000);
  });

  it("refuse une connexion au mauvais mot de passe", async () => {
    const { user } = await createTestUser("refus@example.com");
    const { hashPassword } = await import("@/lib/security/password");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword("secret-123") },
    });

    const response = await login(
      authedRequest("http://localhost/api/v1/auth", "x", {
        email: "refus@example.com",
        password: "mauvais",
      }),
    );
    expect(response.status).toBe(401);
  });

  it("déconnecte en détruisant la session", async () => {
    const { token } = await createTestUser("logout@example.com");
    const response = await logout(
      authedGet("http://localhost/api/v1/auth", token),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("genio_session=;");
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("Permissions côté serveur", () => {
  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  afterEach(async () => {
    await prisma.change.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("un non-membre ne voit rien (403)", async () => {
    const owner = await createTestUser("owner@example.com");
    const stranger = await createTestUser("stranger@example.com");
    const tree = await createTestTree(owner.user.id);

    // un non-membre ne voit pas les arbres de l'autre
    const trees = await listTrees(
      new NextRequest("http://localhost/api/v1/trees", {
        headers: { Cookie: `genio_session=${stranger.token}` },
      }),
    );
    expect(trees.status).toBe(200);
    const body = (await trees.json()) as { trees?: unknown[] };
    expect(Array.isArray(body.trees)).toBe(true);
    expect(body.trees?.length ?? 0).toBe(0);

    // le non-membre ne voit pas l'arbre de l'autre via l'API directe
    const { GET: getTree } = await import("@/app/api/v1/trees/[id]/route");
    const direct = await getTree(
      authedGet("http://localhost/api/v1/trees/" + tree.id, stranger.token),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(direct.status).toBe(403);
  });

  it("un READER voit mais ne peut pas créer", async () => {
    const owner = await createTestUser("owner2@example.com");
    const reader = await createTestUser("reader@example.com");
    const tree = await createTestTree(owner.user.id);
    await prisma.treeMember.create({
      data: { treeId: tree.id, userId: reader.user.id, role: "READER" },
    });

    // le READER peut créer une personne ? non → 403
    const create = await createPerson(
      authedRequest("http://localhost/api/v1/persons", reader.token, {
        treeId: tree.id,
        name: { givenNames: ["X"], surnameParts: ["Y"] },
      }),
    );
    expect(create.status).toBe(403);
  });

  it("un CONTRIBUTOR peut créer mais pas supprimer un arbre", async () => {
    const owner = await createTestUser("owner3@example.com");
    const contributor = await createTestUser("contrib@example.com");
    const tree = await createTestTree(owner.user.id);
    await prisma.treeMember.create({
      data: { treeId: tree.id, userId: contributor.user.id, role: "CONTRIBUTOR" },
    });

    const create = await createPerson(
      authedRequest("http://localhost/api/v1/persons", contributor.token, {
        treeId: tree.id,
        name: { givenNames: ["X"], surnameParts: ["Y"] },
      }),
    );
    expect(create.status).toBe(201);

    const { DELETE: deleteTree } = await import("@/app/api/v1/trees/[id]/route");
    const del = await deleteTree(
      authedGet("http://localhost/api/v1/trees/" + tree.id, contributor.token),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(del.status).toBe(403);
  });

  it("un OWNER peut gérer les membres", async () => {
    const owner = await createTestUser("owner4@example.com");
    const invited = await createTestUser("invite@example.com");
    const tree = await createTestTree(owner.user.id);

    const { POST: addMember } = await import("@/app/api/v1/trees/[id]/members/route");
    const response = await addMember(
      authedRequest(
        `http://localhost/api/v1/trees/${tree.id}/members`,
        owner.token,
        { email: invited.user.email, role: "READER" },
      ),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(response.status).toBe(201);

    const member = await prisma.treeMember.findUnique({
      where: { treeId_userId: { treeId: tree.id, userId: invited.user.id } },
    });
    expect(member?.role).toBe("READER");
  });

  it("un READER ne peut pas gérer les membres", async () => {
    const owner = await createTestUser("owner5@example.com");
    const reader = await createTestUser("reader5@example.com");
    const invited = await createTestUser("invite5@example.com");
    const tree = await createTestTree(owner.user.id);
    await prisma.treeMember.create({
      data: { treeId: tree.id, userId: reader.user.id, role: "READER" },
    });

    const { POST: addMember } = await import("@/app/api/v1/trees/[id]/members/route");
    const response = await addMember(
      authedRequest(
        `http://localhost/api/v1/trees/${tree.id}/members`,
        reader.token,
        { email: invited.user.email, role: "READER" },
      ),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(response.status).toBe(403);
  });
});