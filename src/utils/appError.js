export class AppError extends Error {
    constructor(statusCode, code, message, options = {}) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.action = options.action ?? null;
        this.details = options.details ?? null;
    }
}