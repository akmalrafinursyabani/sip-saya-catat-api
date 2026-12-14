import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { registerTestUser, resetDatabase, sampleBlocks } from "./helpers.js";

describe("Protected Notes CRUD API (/api/v1/notes)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("rejects unauthenticated access to /api/v1/notes with 401", async () => {
    const res = await request(app).get("/api/v1/notes");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("creates notes with client-supplied UUID or server-generated UUID and rejects duplicate IDs with 409", async () => {
    const { authHeader } = await registerTestUser();
    const clientId = crypto.randomUUID();

    const created = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({
        id: clientId,
        title: "Sprint 1 Kickoff",
        blocks: [
          ...sampleBlocks("Heading 1"),
          { id: "blk_3", type: "h2", spans: [{ text: "Heading 2", styles: [] }] },
          { id: "blk_4", type: "h3", spans: [{ text: "Heading 3", styles: [] }] },
          { id: "blk_5", type: "bullet_list", spans: [{ text: "Bullet", styles: [] }] },
          { id: "blk_6", type: "numbered_list", spans: [{ text: "Numbered", styles: [] }] },
          { id: "blk_7", type: "alpha_list", spans: [{ text: "Alpha", styles: [] }] },
        ],
      });

    expect(created.status).toBe(201);
    expect(created.body.note.id).toBe(clientId);
    expect(created.body.note.blocks).toHaveLength(7);
    expect(created.body.note.deletedAt).toBeNull();

    const duplicate = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({ id: clientId, title: "Duplicate", blocks: [] });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("CONFLICT");

    const autoId = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({ title: "Auto ID Note", blocks: [] });
    expect(autoId.status).toBe(201);
    expect(autoId.body.note.id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("validates BlockType, InlineStyle uniqueness, UUID params, and malformed JSON with 400 VALIDATION_ERROR", async () => {
    const { authHeader } = await registerTestUser();

    const badBlock = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({
        title: "Bad Block",
        blocks: [{ id: "blk_1", type: "table", spans: [{ text: "x", styles: [] }] }],
      });
    expect(badBlock.status).toBe(400);
    expect(badBlock.body.error.code).toBe("VALIDATION_ERROR");
    expect(badBlock.body.error.details[0].path).toBe("blocks.0.type");

    const dupStyle = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({
        title: "Dup Style",
        blocks: [{ id: "blk_1", type: "body", spans: [{ text: "x", styles: ["bold", "bold"] }] }],
      });
    expect(dupStyle.status).toBe(400);
    expect(dupStyle.body.error.code).toBe("VALIDATION_ERROR");

    const badUuid = await request(app).get("/api/v1/notes/not-a-uuid").set(authHeader);
    expect(badUuid.status).toBe(400);
    expect(badUuid.body.error.code).toBe("VALIDATION_ERROR");

    const badJson = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .set("Content-Type", "application/json")
      .send("{ broken");
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("enforces user ownership isolation (User B gets 404 SYNC_ACCOUNT for User A's note)", async () => {
    const userA = await registerTestUser("a@example.com");
    const userB = await registerTestUser("b@example.com");

    const created = await request(app)
      .post("/api/v1/notes")
      .set(userA.authHeader)
      .send({ title: "Private Note", blocks: sampleBlocks() });
    const noteId = created.body.note.id;

    const getB = await request(app).get(`/api/v1/notes/${noteId}`).set(userB.authHeader);
    expect(getB.status).toBe(404);
    expect(getB.body.error.code).toBe("NOT_FOUND");
    expect(getB.body.error.action?.type).toBe("SYNC_ACCOUNT");

    const putB = await request(app)
      .put(`/api/v1/notes/${noteId}`)
      .set(userB.authHeader)
      .send({ title: "Hijack", blocks: [] });
    expect(putB.status).toBe(404);

    const delB = await request(app).delete(`/api/v1/notes/${noteId}`).set(userB.authHeader);
    expect(delB.status).toBe(404);
  });

  it("supports list search, updatedAfter, PUT update, soft DELETE, and includeDeleted=true", async () => {
    const { authHeader } = await registerTestUser();

    const note1 = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({ title: "Grocery List", blocks: sampleBlocks("Eggs") });
    const note2 = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({ title: "Meeting Notes", blocks: sampleBlocks("Agenda") });

    const searchRes = await request(app)
      .get("/api/v1/notes?search=grocery")
      .set(authHeader);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.notes).toHaveLength(1);
    expect(searchRes.body.notes[0].id).toBe(note1.body.note.id);

    const editedAt = new Date(Date.now() + 60_000).toISOString();
    const updatedAfterCursor = new Date(Date.now() + 30_000).toISOString();
    const putRes = await request(app)
      .put(`/api/v1/notes/${note1.body.note.id}`)
      .set(authHeader)
      .send({
        title: "Grocery List (Updated)",
        blocks: sampleBlocks("Eggs & Milk"),
        updatedAt: editedAt,
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.note.title).toBe("Grocery List (Updated)");
    expect(putRes.body.note.updatedAt).toBe(editedAt);

    const afterRes = await request(app)
      .get(`/api/v1/notes?updatedAfter=${encodeURIComponent(updatedAfterCursor)}`)
      .set(authHeader);
    expect(afterRes.status).toBe(200);
    expect(afterRes.body.notes.map((n) => n.id)).toEqual([note1.body.note.id]);

    const delRes = await request(app)
      .delete(`/api/v1/notes/${note2.body.note.id}`)
      .set(authHeader);
    expect(delRes.status).toBe(200);
    expect(delRes.body.id).toBe(note2.body.note.id);
    expect(delRes.body.deletedAt).toBeTruthy();

    const activeList = await request(app).get("/api/v1/notes").set(authHeader);
    expect(activeList.body.notes).toHaveLength(1);

    const allList = await request(app)
      .get("/api/v1/notes?includeDeleted=true")
      .set(authHeader);
    expect(allList.body.notes).toHaveLength(2);

    const deletedGet = await request(app)
      .get(`/api/v1/notes/${note2.body.note.id}`)
      .set(authHeader);
    expect(deletedGet.status).toBe(404);
  });
});
