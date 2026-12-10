import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, env.jwtSecret, {
    expiresIn: "7d",
  });
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function registerUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new AppError(
      409,
      "CONFLICT",
      "Looks like you already have an account with this email. Try signing in instead!",
      { action: { type: "SIGN_IN", label: "Sign in instead" } },
    );
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await prisma.user.create({
    data: { email: normalizedEmail, passwordHash },
  });

  return {
    token: signToken(user),
    user: toPublicUser(user),
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });


  const isMatch = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !isMatch) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "We couldn't sign you in with that email and password. Double-check and try again!",
      { action: { type: "RETRY", label: "Try again" } },
    );
  }

  return {
    token: signToken(user),
    user: toPublicUser(user),
  };
}

export async function getCurrentUser(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "We couldn't find your account. Please sign in again to continue.",
      { action: { type: "SIGN_IN", label: "Sign in to your account" } },
    );
  }
  return toPublicUser(user);
}