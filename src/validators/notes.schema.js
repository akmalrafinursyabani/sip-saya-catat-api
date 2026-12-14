import { z } from "zod";

export const BLOCK_TYPES = [
  "h1",
  "h2",
  "h3",
  "body",
  "bullet_list",
  "numbered_list",
  "alpha_list",
];

export const INLINE_STYLES = ["bold", "italic", "underline"];

export const textSpanSchema = z.object({
  text: z.string({ error: "Each text span needs a text string." }),
  styles: z
    .array(
      z.enum(INLINE_STYLES, {
        error: "This text style isn't supported yet — try bold, italic, or underline.",
      }),
    )
    .refine((styles) => new Set(styles).size === styles.length, {
      message: "Each text style can only be applied once per span.",
    }),
});

export const blockSchema = z.object({
  id: z
    .string({ error: "Each block needs an id." })
    .min(1, "Each block needs an id.")
    .max(64, "Block id is a bit too long (max 64 characters)."),
  type: z.enum(BLOCK_TYPES, {
    error: "This formatting style isn't supported yet — try Heading 1–3, Body, or List.",
  }),
  spans: z.array(textSpanSchema).min(1, "Each block needs at least one text span."),
});

export const createNoteSchema = z.object({
  id: z.uuid("Note ID must be a valid UUID.").optional(),
  title: z
    .string({ error: "Note title must be text." })
    .max(200, "Note title is a bit too long (max 200 characters)."),
  blocks: z
    .array(blockSchema, { error: "Note content must be a list of blocks." })
    .max(500, "This note has too many blocks right now (max 500)."),
});

export const updateNoteSchema = z.object({
  title: z
    .string({ error: "Note title must be text." })
    .max(200, "Note title is a bit too long (max 200 characters)."),
  blocks: z
    .array(blockSchema, { error: "Note content must be a list of blocks." })
    .max(500, "This note has too many blocks right now (max 500)."),
  updatedAt: z.iso.datetime({ message: "updatedAt must be a valid ISO-8601 UTC timestamp." }).optional(),
});

export const noteIdParamsSchema = z.object({
  id: z.uuid("That note ID doesn't look valid."),
});

export const listNotesQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(200, "Search query is a bit too long (max 200 characters).")
    .optional(),
  updatedAfter: z.iso
    .datetime({ message: "updatedAfter must be a valid ISO-8601 UTC timestamp." })
    .optional(),
  includeDeleted: z
    .enum(["true", "false"], {
      error: "includeDeleted must be either 'true' or 'false'.",
    })
    .optional()
    .transform((value) => value === "true"),
});

export const syncNoteItemSchema = z.object({
  id: z.uuid("Each synced note must have a valid UUID."),
  title: z
    .string({ error: "Note title must be text." })
    .max(200, "Note title is a bit too long (max 200 characters)."),
  blocks: z
    .array(blockSchema, { error: "Note content must be a list of blocks." })
    .max(500, "This note has too many blocks right now (max 500)."),
  createdAt: z.iso.datetime({ message: "createdAt must be a valid ISO-8601 UTC timestamp." }),
  updatedAt: z.iso.datetime({ message: "updatedAt must be a valid ISO-8601 UTC timestamp." }),
  deletedAt: z.iso
    .datetime({ message: "deletedAt must be a valid ISO-8601 UTC timestamp or null." })
    .nullable(),
});

export const syncNotesSchema = z.object({
  lastSyncedAt: z.iso
    .datetime({ message: "lastSyncedAt must be a valid ISO-8601 UTC timestamp or null." })
    .nullable(),
  changes: z
    .array(syncNoteItemSchema, { error: "changes must be an array of note items." })
    .max(200, "Please sync at most 200 notes per batch."),
});
