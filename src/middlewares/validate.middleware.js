import { AppError } from "../utils/appError.js";

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function buildValidationError(error, fallbackMessage) {
  return new AppError(400, "VALIDATION_ERROR", fallbackMessage, {
    details: formatZodIssues(error),
  });
}

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return next(
        buildValidationError(
          result.error,
          "Hmm, a few details look a bit off. Double-check your input and try again!",
        ),
      );
    }

    req.body = result.data;
    return next();
  };
}

export function validateParams(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params ?? {});
    if (!result.success) {
      return next(
        buildValidationError(
          result.error,
          "That link looks a bit off. Double-check the ID and try again!",
        ),
      );
    }

    req.validatedParams = result.data;
    return next();
  };
}

export function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      return next(
        buildValidationError(
          result.error,
          "Some filter options look a bit off. Try adjusting your search or filter!",
        ),
      );
    }

    req.validatedQuery = result.data;
    return next();
  };
}