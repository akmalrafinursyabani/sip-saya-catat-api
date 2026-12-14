import {
  createNote,
  deleteNote,
  getNoteById,
  listNotes,
  updateNote,
} from "../services/notes.service.js";
import { syncNotes } from "../services/sync.service.js";

export async function list(req, res) {
  const result = await listNotes(req.user.id, req.validatedQuery);
  return res.status(200).json(result);
}

export async function create(req, res) {
  const result = await createNote(req.user.id, req.body);
  return res.status(201).json(result);
}

export async function getById(req, res) {
  const result = await getNoteById(req.user.id, req.validatedParams.id);
  return res.status(200).json(result);
}

export async function update(req, res) {
  const result = await updateNote(req.user.id, req.validatedParams.id, req.body);
  return res.status(200).json(result);
}

export async function remove(req, res) {
  const result = await deleteNote(req.user.id, req.validatedParams.id);
  return res.status(200).json(result);
}

export async function sync(req, res) {
  const result = await syncNotes(req.user.id, req.body);
  return res.status(200).json(result);
}
