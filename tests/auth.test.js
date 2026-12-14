import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { registerTestUser, resetDatabase } from "./helpers.js";

describe("Health & Auth API (/api/v1/health, /api/v1/auth)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/health returns 200 ok with ISO timestamp", async () => {
    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(Number.isNaN(Date.parse(res.body.timestamp))).toBe(false);
  });

  it("POST /api/v1/auth/register creates a user, normalizes email, and never exposes passwordHash", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "  Akmal@Example.COM ",
      password: "secretPass123",
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      email: "akmal@example.com",
    });
    expect(res.body.user.id).toBeTruthy();
    expect(res.body.user.createdAt).toBeTruthy();
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it("POST /api/v1/auth/register returns 409 CONFLICT with SIGN_IN action for duplicate email", async () => {
    await registerTestUser("akmal@example.com");

    const res = await request(app).post("/api/v1/auth/register").send({
      email: "AKMAL@example.com",
      password: "anotherPassword123",
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect(res.body.error.action?.type).toBe("SIGN_IN");
  });

  it("POST /api/v1/auth/register returns 400 VALIDATION_ERROR for short password or bad email", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "not-an-email",
      password: "123",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  it("POST /api/v1/auth/login returns 200 with JWT on valid credentials", async () => {
    await registerTestUser("akmal@example.com", "secretPass123");

    const res = await request(app).post("/api/v1/auth/login").send({
      email: "akmal@example.com",
      password: "secretPass123",
    });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe("akmal@example.com");
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it("POST /api/v1/auth/login returns the same 401 UNAUTHORIZED for unknown email or wrong password", async () => {
    await registerTestUser("akmal@example.com", "secretPass123");

    const wrongPass = await request(app).post("/api/v1/auth/login").send({
      email: "akmal@example.com",
      password: "wrongPassword",
    });
    const unknownEmail = await request(app).post("/api/v1/auth/login").send({
      email: "nobody@example.com",
      password: "secretPass123",
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPass.body.error.code).toBe("UNAUTHORIZED");
    expect(unknownEmail.body.error.code).toBe("UNAUTHORIZED");
    expect(wrongPass.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it("GET /api/v1/auth/me returns 200 with valid Bearer JWT and 401 without or with invalid JWT", async () => {
    const { authHeader, user } = await registerTestUser("akmal@example.com");

    const okRes = await request(app).get("/api/v1/auth/me").set(authHeader);
    expect(okRes.status).toBe(200);
    expect(okRes.body.user).toEqual(user);

    const noTokenRes = await request(app).get("/api/v1/auth/me");
    expect(noTokenRes.status).toBe(401);
    expect(noTokenRes.body.error.code).toBe("UNAUTHORIZED");
    expect(noTokenRes.body.error.action?.type).toBe("SIGN_IN");

    const badTokenRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer tampered.jwt.token");
    expect(badTokenRes.status).toBe(401);
    expect(badTokenRes.body.error.code).toBe("UNAUTHORIZED");
  });
});
