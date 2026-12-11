import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

export async function resetDatabase() {
  await prisma.note.deleteMany();
  await prisma.user.deleteMany();
}

export async function registerTestUser(
  email = "akmal@example.com",
  password = "secretPass123",
) {
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({ email, password });

  return {
    token: res.body.token,
    user: res.body.user,
    authHeader: { Authorization: `Bearer ${res.body.token}` },
  };
}

export function sampleBlocks(text = "Hello Sip Saya Catat") {
  return [
    {
      id: "blk_1",
      type: "h1",
      spans: [{ text, styles: ["bold"] }],
    },
    {
      id: "blk_2",
      type: "body",
      spans: [
        { text: "Formatted ", styles: [] },
        { text: "rich text", styles: ["bold", "italic", "underline"] },
      ],
    },
  ];
}
