import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/appError.js";

function unauthorizedError() {
  return new AppError(
    401,
    "UNAUTHORIZED",
    "Your session took a little break. Sign in again to keep your notes synced.",
    { action: { type: "SIGN_IN", label: "Sign in to your account" } },
  );
}

export default function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(unauthorizedError());
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    req.user = { id: decoded.sub, email: decoded.email };
    return next();
  } catch {
    return next(unauthorizedError());
  }
}