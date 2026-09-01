import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET as listComments, POST as addComment } from "@/app/api/v1/comments/route";
import { GET as listNotifications, PATCH as markRead } from "@/app/api/v1/notifications/route";
import { GET as listActivities } from "@/app/api/v1/activities/route";
import {
  createTestTree,
  createTestUser,
} from "@/test/auth-helper";

let token = "";
let userId = "";

function authed(url: string, body?: unknown, method = "GET"): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Cookie: `genio_session=${token}`,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("API v1 — collaboration", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.activity.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("ajoute un commentaire à une personne sans altérer les faits", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const before = person.name;

    const response = await addComment(
      authed(
        "http://localhost/api/v1/comments",
        {
          treeId: tree.id,
          objectType: "PERSON",
          objectId: person.id,
          body: "À vérifier dans les registres.",
        },
        "POST",
      ),
    );
    expect(response.status).toBe(201);

    const after = await prisma.person.findUnique({ where: { id: person.id } });
    expect(after?.name).toEqual(before); // le commentaire n'altère pas la personne

    const list = await listComments(
      authed(`http://localhost/api/v1/comments?treeId=${tree.id}`),
    );
    const body = (await list.json()) as { comments: { body: string }[] };
    expect(body.comments).toHaveLength(1);
    expect(body.comments[0].body).toBe("À vérifier dans les registres.");
  });

  it("liste les notifications de l'utilisateur et les marque comme lues", async () => {
    const tree = await createTestTree(userId);
    await prisma.notification.create({
      data: {
        treeId: tree.id,
        userId,
        type: "COLLABORATION",
        title: "Bienvenue sur votre arbre",
      },
    });

    const list = await listNotifications(authed("http://localhost/api/v1/notifications"));
    const body = (await list.json()) as {
      notifications: { id: string; read: boolean }[];
    };
    expect(body.notifications).toHaveLength(1);
    expect(body.notifications[0].read).toBe(false);

    const mark = await markRead(
      authed(
        "http://localhost/api/v1/notifications",
        { id: body.notifications[0].id },
        "PATCH",
      ),
    );
    expect(mark.status).toBe(200);

    const listAfter = await listNotifications(authed("http://localhost/api/v1/notifications"));
    const bodyAfter = (await listAfter.json()) as {
      notifications: { read: boolean }[];
    };
    expect(bodyAfter.notifications[0].read).toBe(true);
  });

  it("liste l'activité de l'arbre", async () => {
    const tree = await createTestTree(userId);
    await prisma.activity.create({
      data: {
        treeId: tree.id,
        actorId: userId,
        type: "PERSON_CREATED",
        objectType: "PERSON",
        objectId: "p1",
      },
    });

    const response = await listActivities(
      authed(`http://localhost/api/v1/activities?treeId=${tree.id}`),
    );
    const body = (await response.json()) as { activities: unknown[] };
    expect(body.activities).toHaveLength(1);
  });
});