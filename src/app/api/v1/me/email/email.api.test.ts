import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { PATCH as updateEmail } from "@/app/api/v1/me/email/route";
import { authedRequest, createTestUser } from "@/test/auth-helper";

let token = "";
let userId = "";
const URL = "http://localhost/api/v1/me/email";

describe("API v1 — changement d'e-mail", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  it("change l'e-mail avec le bon mot de passe (normalisé en minuscules)", async () => {
    const response = await updateEmail(
      authedRequest(URL, token, { email: "  Nouveau@Example.com ", currentPassword: "password-123" }, "PATCH"),
    );
    expect(response.status).toBe(200);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    expect(user?.email).toBe("nouveau@example.com");
  });

  it("refuse un mot de passe actuel incorrect", async () => {
    const before = await prisma.user.findUnique({ where: { id: userId } });
    const response = await updateEmail(
      authedRequest(URL, token, { email: "nouveau@example.com", currentPassword: "faux" }, "PATCH"),
    );
    expect(response.status).toBe(401);
    const after = await prisma.user.findUnique({ where: { id: userId } });
    expect(after?.email).toBe(before?.email);
  });

  it("refuse un e-mail invalide", async () => {
    const response = await updateEmail(
      authedRequest(URL, token, { email: "pas-un-email", currentPassword: "password-123" }, "PATCH"),
    );
    expect(response.status).toBe(400);
  });

  it("refuse un e-mail déjà utilisé", async () => {
    const other = await createTestUser("autre@example.com");
    expect(other.user.email).toBe("autre@example.com");
    const response = await updateEmail(
      authedRequest(URL, token, { email: "autre@example.com", currentPassword: "password-123" }, "PATCH"),
    );
    expect(response.status).toBe(409);
  });

  it("exige une session", async () => {
    const response = await updateEmail(
      new NextRequest(URL, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "x@example.com", currentPassword: "password-123" }),
      }),
    );
    expect(response.status).toBe(401);
  });
});
