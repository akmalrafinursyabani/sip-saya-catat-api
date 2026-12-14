import { prisma } from "../config/prisma.js";
import { toPublicNote } from "./notes.service.js";

/**
 * Two-way Local-First Sync using Last-Write-Wins (LWW) on `updatedAt`.
 *
 * 1. Push phase: For each incoming change, insert if new, update if
 *    `client.updatedAt >= server.updatedAt`, or skip if server holds a newer edit
 *    (or if the UUID belongs to a different account).
 * 2. Pull phase: Return all user notes on initial sync (`lastSyncedAt === null`),
 *    or delta notes updated since `lastSyncedAt` (plus authoritative server versions
 *    of any skipped IDs) including soft-deleted tombstones.
 */
export async function syncNotes(userId, { lastSyncedAt, changes }) {
  const lastSyncedDate = lastSyncedAt ? new Date(lastSyncedAt) : null;

  return prisma.$transaction(async (tx) => {
    const appliedIds = [];
    const skippedIds = [];
    const ownedSkippedIds = [];

    for (const item of changes) {
      const clientCreatedAt = new Date(item.createdAt);
      const clientUpdatedAt = new Date(item.updatedAt);
      const clientDeletedAt = item.deletedAt ? new Date(item.deletedAt) : null;

      const existing = await tx.note.findUnique({
        where: { id: item.id },
      });

      if (!existing) {
        await tx.note.create({
          data: {
            id: item.id,
            userId,
            title: item.title,
            blocksJson: JSON.stringify(item.blocks),
            createdAt: clientCreatedAt,
            updatedAt: clientUpdatedAt,
            deletedAt: clientDeletedAt,
          },
        });
        appliedIds.push(item.id);
        continue;
      }

      // Cross-account protection: never touch or leak another user's note
      if (existing.userId !== userId) {
        skippedIds.push(item.id);
        continue;
      }

      if (clientUpdatedAt.getTime() >= existing.updatedAt.getTime()) {
        await tx.note.update({
          where: { id: item.id },
          data: {
            title: item.title,
            blocksJson: JSON.stringify(item.blocks),
            updatedAt: clientUpdatedAt,
            deletedAt: clientDeletedAt,
          },
        });
        appliedIds.push(item.id);
      } else {
        skippedIds.push(item.id);
        ownedSkippedIds.push(item.id);
      }
    }

    const pullWhere = lastSyncedDate
      ? {
          userId,
          OR: [
            { serverUpdatedAt: { gt: lastSyncedDate } },
            ...(ownedSkippedIds.length > 0 ? [{ id: { in: ownedSkippedIds } }] : []),
          ],
        }
      : { userId };

    const serverNotes = await tx.note.findMany({
      where: pullWhere,
      orderBy: { updatedAt: "desc" },
    });

    const maxServerUpdatedMs = serverNotes.reduce(
      (max, note) => Math.max(max, note.serverUpdatedAt.getTime()),
      Date.now(),
    );

    return {
      serverTime: new Date(maxServerUpdatedMs).toISOString(),
      appliedIds,
      skippedIds,
      notes: serverNotes.map(toPublicNote),
    };
  });
}
