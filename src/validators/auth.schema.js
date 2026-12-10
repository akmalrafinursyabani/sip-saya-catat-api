import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  password: z
    .string()
    .min(8, "Password needs at least 8 characters to keep your notes safe.")
    .max(128, "Password is a bit too long (max 128 characters)."),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
});