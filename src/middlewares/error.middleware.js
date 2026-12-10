import { AppError } from "../utils/appError.js";

export function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
        const errorBody = {
            code: err.code,
            message: err.message
        }
        if (err.action) errorBody.action = err.action;
        if (err.details) errorBody.details = err.details;

        return res.status(err.statusCode).json({ error: errorBody });
    }

    console.error("Unhandled error:", err);
    return res.status(500).json({
        error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "Something hiccuped on our side. Give it a moment and try again!",
        }
    });
}