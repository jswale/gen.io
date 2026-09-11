import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { PATCH as updateMe } from "@/app/api/v1/me/route";
import { authedRequest, createTestUser } from "@/test/auth-helper";

let token = "";
let userId = "";

describe("API v1 — Mon compte", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  it("met à jour le nom affiché", async () => {
    const response = await updateMe(
      new NextRequest("http://localhost/api/v1/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: `genio_session=${token}`,
        },
        body: JSON.stringify({ displayName: "Marie Dupont" }),
      }),
    );
    expect(response.status).toBe(200);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    expect(user?.displayName).toBe("Marie Dupont");
  });

  it("met à jour la langue", async () => {
    const response = await updateMe(
      authedRequest("http://localhost/api/v1/me", token, { language: "en" }, "PATCH"),
    );
    expect(response.status).toBe(200);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    expect(user?.language).toBe("en");
  });

  it("rejette une langue invalide", async () => {
    const response = await updateMe(
      authedRequest(
        "http://localhost/api/v1/me",
        token,
        { language: "es" },
        "PATCH",
      ),
    );
    expect(response.status).toBe(400);
  });

  it("refuse sans authentification", async () => {
    const response = await updateMe(
      new NextRequest("http://localhost/api/v1/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "en" }),
      }),
    );
    expect(response.status).toBe(401);
  });
});