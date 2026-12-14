import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { registerTestUser, resetDatabase, sampleBlocks } from "./helpers.js";

describe("Two-Way Local-First Sync API (POST /api/v1/notes/sync)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("performs first-login full sync (lastSyncedAt: null), auto-uploading offline guest notes and pulling server notes", async () => {
    const { authHeader } = await registerTestUser();

    // Existing cloud note created on Web before Android signed in
    const webNoteRes = await request(app)
      .post("/api/v1/notes")
      .set(authHeader)
      .send({ title: "Web Draft", blocks: sampleBlocks("From Web") });
    const webNoteId = webNoteRes.body.note.id;

    // Offline Android guest note uploaded on first login
    const guestNoteId = crypto.randomUUID();
    const syncRes = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: null,
        changes: [
          {
            id: guestNoteId,
            title: "Offline Guest Note",
            blocks: sampleBlocks("Written on airplane"),
            createdAt: "2026-12-10T08:00:00.000Z",
            updatedAt: "2026-12-10T08:15:00.000Z",
            deletedAt: null,
          },
        ],
      });

    expect(syncRes.status).toBe(200);
    expect(Number.isNaN(Date.parse(syncRes.body.serverTime))).toBe(false);
    expect(syncRes.body.appliedIds).toEqual([guestNoteId]);
    expect(syncRes.body.skippedIds).toEqual([]);
    expect(syncRes.body.notes.map((n) => n.id).sort()).toEqual([guestNoteId, webNoteId].sort());
  });

  it("resolves Last-Write-Wins conflicts: newer client wins, stale client is skipped and receives authoritative server note", async () => {
    const { authHeader } = await registerTestUser();
    const noteId = crypto.randomUUID();

    // Seed initial note at 10:00Z
    await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: null,
        changes: [
          {
            id: noteId,
            title: "v1 Server",
            blocks: sampleBlocks("v1"),
            createdAt: "2026-12-11T09:00:00.000Z",
            updatedAt: "2026-12-11T10:00:00.000Z",
            deletedAt: null,
          },
        ],
      });

    // Newer client edit (10:30Z >= 10:00Z) -> APPLIED
    const newerRes = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: null,
        changes: [
          {
            id: noteId,
            title: "v2 Newer Client",
            blocks: sampleBlocks("v2"),
            createdAt: "2026-12-11T09:00:00.000Z",
            updatedAt: "2026-12-11T10:30:00.000Z",
            deletedAt: null,
          },
        ],
      });
    expect(newerRes.status).toBe(200);
    expect(newerRes.body.appliedIds).toEqual([noteId]);
    expect(newerRes.body.skippedIds).toEqual([]);
    expect(newerRes.body.notes[0].title).toBe("v2 Newer Client");

    // Stale client edit (10:15Z < 10:30Z) -> SKIPPED, authoritative v2 returned
    const staleRes = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: newerRes.body.serverTime,
        changes: [
          {
            id: noteId,
            title: "Stale Offline Edit",
            blocks: sampleBlocks("stale"),
            createdAt: "2026-12-11T09:00:00.000Z",
            updatedAt: "2026-12-11T10:15:00.000Z",
            deletedAt: null,
          },
        ],
      });
    expect(staleRes.status).toBe(200);
    expect(staleRes.body.appliedIds).toEqual([]);
    expect(staleRes.body.skippedIds).toEqual([noteId]);
    expect(staleRes.body.notes).toHaveLength(1);
    expect(staleRes.body.notes[0].title).toBe("v2 Newer Client");
  });

  it("propagates soft-delete tombstones and returns only delta notes changed after lastSyncedAt", async () => {
    const { authHeader } = await registerTestUser();
    const noteKeepId = crypto.randomUUID();
    const noteDeleteId = crypto.randomUUID();

    // Initial sync with 2 notes
    const sync1 = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: null,
        changes: [
          {
            id: noteKeepId,
            title: "Keep Me",
            blocks: sampleBlocks("keep"),
            createdAt: "2026-12-11T08:00:00.000Z",
            updatedAt: "2026-12-11T08:00:00.000Z",
            deletedAt: null,
          },
          {
            id: noteDeleteId,
            title: "Delete Me",
            blocks: sampleBlocks("delete"),
            createdAt: "2026-12-11T08:00:00.000Z",
            updatedAt: "2026-12-11T08:00:00.000Z",
            deletedAt: null,
          },
        ],
      });
    expect(sync1.status).toBe(200);
    const cursor = sync1.body.serverTime;

    // Wait 10ms so SQLite serverUpdatedAt strictly exceeds previous cursor
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Device A soft-deletes noteDeleteId via DELETE endpoint
    const delRes = await request(app)
      .delete(`/api/v1/notes/${noteDeleteId}`)
      .set(authHeader);
    expect(delRes.status).toBe(200);

    // Device B pulls delta since `cursor` -> receives ONLY the tombstone
    const sync2 = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({ lastSyncedAt: cursor, changes: [] });

    expect(sync2.status).toBe(200);
    expect(sync2.body.notes).toHaveLength(1);
    expect(sync2.body.notes[0].id).toBe(noteDeleteId);
    expect(sync2.body.notes[0].deletedAt).toBeTruthy();
  });

  it("prevents cross-user UUID collision from overwriting or leaking another user's note", async () => {
    const userA = await registerTestUser("a@example.com");
    const userB = await registerTestUser("b@example.com");

    const noteA = await request(app)
      .post("/api/v1/notes")
      .set(userA.authHeader)
      .send({ title: "User A Secret", blocks: sampleBlocks("secret") });
    const secretId = noteA.body.note.id;

    // User B tries to push a future-dated overwrite with User A's note UUID
    const attackRes = await request(app)
      .post("/api/v1/notes/sync")
      .set(userB.authHeader)
      .send({
        lastSyncedAt: null,
        changes: [
          {
            id: secretId,
            title: "Overwritten by B",
            blocks: sampleBlocks("pwned"),
            createdAt: "2026-12-11T00:00:00.000Z",
            updatedAt: "2099-01-01T00:00:00.000Z",
            deletedAt: null,
          },
        ],
      });

    expect(attackRes.status).toBe(200);
    expect(attackRes.body.appliedIds).toEqual([]);
    expect(attackRes.body.skippedIds).toEqual([secretId]);
    expect(attackRes.body.notes).toEqual([]);

    // Verify User A's note is untouched
    const verifyA = await request(app)
      .get(`/api/v1/notes/${secretId}`)
      .set(userA.authHeader);
    expect(verifyA.status).toBe(200);
    expect(verifyA.body.note.title).toBe("User A Secret");
  });

  it("returns 400 VALIDATION_ERROR on invalid sync payloads", async () => {
    const { authHeader } = await registerTestUser();

    const res = await request(app)
      .post("/api/v1/notes/sync")
      .set(authHeader)
      .send({
        lastSyncedAt: "not-a-timestamp",
        changes: [],
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
