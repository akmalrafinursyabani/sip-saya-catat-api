import { AppError } from "../utils/appError.js";

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          "Hmm, a few details look a bit off. Double-check your input and try again!",
          { details },
        ),
      );
    }

    req.body = result.data;
    return next();
  };
}