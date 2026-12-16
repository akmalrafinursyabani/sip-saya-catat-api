import cors from "cors";
import express from "express";
import { errorHandler } from "./middlewares/error.middleware.js";
import { requestLogger } from "./middlewares/requestLogger.middleware.js";
import authRoutes from "./routes/auth.routes.js";
import healthRoutes from "./routes/health.routes.js";
import notesRoutes from "./routes/notes.routes.js";
import { AppError } from "./utils/appError.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/notes", notesRoutes);

app.use((_req, _res, next) => {
  next(
    new AppError(404, "NOT_FOUND", "We couldn't find the page or endpoint you're looking for.", {
      action: { type: "GO_HOME", label: "Go back home" },
    }),
  );
});

app.use(errorHandler);

export default app;