import { Router } from "express";
import { create, getById, list, remove, sync, update } from "../controllers/notes.controller.js";
import requireAuth from "../middlewares/auth.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middlewares/validate.middleware.js";
import {
  createNoteSchema,
  listNotesQuerySchema,
  noteIdParamsSchema,
  syncNotesSchema,
  updateNoteSchema,
} from "../validators/notes.schema.js";

const router = Router();

// Every /notes endpoint requires a valid Bearer JWT
router.use(requireAuth);

router.get("/", validateQuery(listNotesQuerySchema), list);
router.post("/", validateBody(createNoteSchema), create);
router.post("/sync", validateBody(syncNotesSchema), sync);
router.get("/:id", validateParams(noteIdParamsSchema), getById);
router.put("/:id", validateParams(noteIdParamsSchema), validateBody(updateNoteSchema), update);
router.delete("/:id", validateParams(noteIdParamsSchema), remove);

export default router;
