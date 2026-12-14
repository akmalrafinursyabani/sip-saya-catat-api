import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    pool: "forks",
    fileParallelism: false,
    globalSetup: ["./tests/globalSetup.js"],
    env: {
      DATABASE_URL: "file:./test.db",
      JWT_SECRET: "test-jwt-secret-sip-saya-catat",
      PORT: "1411",
    },
  },
});
