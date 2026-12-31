import "server-only";
import { z } from "zod";

const optional = z.string().trim().transform((v) => v || undefined).optional();

// På Vercel vet miljön själv sin adress. BETTER_AUTH_URL behövs bara lokalt eller för att välja en annan.
const vercelHost =
  process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().transform((v) => v.replace(/\/$/, "")),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  SMTP_URL: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  CONTACT_EMAIL: optional,
  ADMIN_EMAILS: z.string().default("").transform((v) => v.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)),
});

const parsed = schema.safeParse({
  ...process.env,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || (vercelHost && `https://${vercelHost}`),
});
if (!parsed.success) {
  throw new Error(`Miljövariabler saknas eller är fel (se .env.example):\n${z.prettifyError(parsed.error)}`);
}
export const env = parsed.data;
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
