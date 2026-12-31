import "server-only";
import { z } from "zod";

const optional = z.string().trim().transform((v) => v || undefined).optional();

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().transform((v) => v.replace(/\/$/, "")),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  SMTP_URL: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  ADMIN_EMAILS: z.string().default("").transform((v) => v.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Miljövariabler saknas eller är fel (se .env.example):\n${z.prettifyError(parsed.error)}`);
}
export const env = parsed.data;
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
