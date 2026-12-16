/**
 * Lightweight dev request logger for the Express API terminal.
 * Automatically stays silent during automated tests (`NODE_ENV === "test"`),
 * and never prints request bodies, passwords, or Authorization headers.
 */
export function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === "test") {
    return next();
  }

  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    const status = res.statusCode;
    const errorTag = res.locals?.errorCode ? ` [${res.locals.errorCode}]` : "";
    const line = `[API] ${req.method} ${req.originalUrl} -> ${status} (${durationMs}ms)${errorTag}`;

    if (status >= 500) {
      console.error(line);
    } else if (status >= 400) {
      console.warn(line);
    } else {
      console.info(line);
    }
  });

  return next();
}
