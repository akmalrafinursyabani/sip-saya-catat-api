import { AppError } from "../utils/appError.js";

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    res.locals.errorCode = err.code;
    const errorBody = {
      code: err.code,
      message: err.message,
    };
    if (err.action) errorBody.action = err.action;
    if (err.details) errorBody.details = err.details;

    if (process.env.NODE_ENV !== "test" && err.details?.length) {
      console.warn(`[API][Validation] ${err.code}:`, err.details);
    }

    return res.status(err.statusCode).json({ error: errorBody });
  }

  // Malformed JSON request body from express.json()
  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    res.locals.errorCode = "VALIDATION_ERROR";
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "We couldn't read that request format. Double-check your JSON and try again!",
      },
    });
  }

  res.locals.errorCode = "INTERNAL_SERVER_ERROR";
  console.error("[API][Unhandled]", err);
  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Something hiccuped on our side. Give it a moment and try again!",
    },
  });
}