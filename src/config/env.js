import "dotenv/config";

export const env = {
    port: Number(process.env.PORT) || 1411,
    jwtSecret: process.env.JWT_SECRET,
    databaseUrl: process.env.DATABASE_URL
};

if (!env.jwtSecret) {
    throw new Error("JWT_SECRET is not defined in the environment variables.");
}