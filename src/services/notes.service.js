import crypto from "node:crypto";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";

export function toPublicNote(note) {
  return {
    id: note.id,
    title: note.title,
    blocks: JSON.parse(note.blocksJson),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    deletedAt: note.deletedAt ? note.deletedAt.toISOString() : null,
  };
}

function noteNotFoundError() {
  return new AppError(
    404,
    "NOT_FOUND",
    "We couldn't find this note in your account yet. It might still be waiting to sync from another device.",
    { action: { type: "SYNC_ACCOUNT", label: "Sync notes across this account" } },
  );
}

export async function listNotes(userId, { search, updatedAfter, includeDeleted = false }) {
  const where = { userId };

  if (!includeDeleted) {
    where.deletedAt = null;
  }

  if (search) {
    where.title = { contains: search };
  }

  if (updatedAfter) {
    where.updatedAt = { gt: new Date(updatedAfter) };
  }

  const notes = await prisma.note.findMany({
    where,
    orderBy: { updatedAt: "desc" },
  });

  return { notes: notes.map(toPublicNote) };
}

export async function createNote(userId, { id, title, blocks }) {
  const noteId = id ?? crypto.randomUUID();

  const existing = await prisma.note.findUnique({
    where: { id: noteId },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(
      409,
      "CONFLICT",
      "A note with this ID already exists. Try syncing your notes to get the latest copy!",
      { action: { type: "SYNC_ACCOUNT", label: "Sync notes across this account" } },
    );
  }

  const now = new Date();
  const note = await prisma.note.create({
    data: {
      id: noteId,
      userId,
      title,
      blocksJson: JSON.stringify(blocks),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  });

  return { note: toPublicNote(note) };
}

export async function getNoteById(userId, noteId) {
  const note = await prisma.note.findFirst({
    where: {
      id: noteId,
      userId,
      deletedAt: null,
    },
  });

  if (!note) {
    throw noteNotFoundError();
  }

  return { note: toPublicNote(note) };
}

export async function updateNote(userId, noteId, { title, blocks, updatedAt }) {
  const existing = await prisma.note.findFirst({
    where: {
      id: noteId,
      userId,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (!existing) {
    throw noteNotFoundError();
  }

  const nextUpdatedAt = updatedAt ? new Date(updatedAt) : new Date();
  const updated = await prisma.note.update({
    where: { id: noteId },
    data: {
      title,
      blocksJson: JSON.stringify(blocks),
      updatedAt: nextUpdatedAt,
    },
  });

  return { note: toPublicNote(updated) };
}

export async function deleteNote(userId, noteId) {
  const existing = await prisma.note.findFirst({
    where: {
      id: noteId,
      userId,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (!existing) {
    throw noteNotFoundError();
  }

  const now = new Date();
  const deleted = await prisma.note.update({
    where: { id: noteId },
    data: {
      deletedAt: now,
      updatedAt: now,
    },
  });

  return {
    id: deleted.id,
    deletedAt: deleted.deletedAt.toISOString(),
    updatedAt: deleted.updatedAt.toISOString(),
  };
}
