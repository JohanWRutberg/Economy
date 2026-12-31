import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { type CurrentUser, requireUser } from "./session";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };

/** Fel som är skrivet för användaren och får visas som det är. */
export class UserError extends Error {}

/** Validerar indata med zod, kräver inloggning och gör fel till begripliga svar. */
export async function run<S extends z.ZodType, T>(
  schema: S, input: unknown, handler: (data: z.output<S>, user: CurrentUser) => Promise<T>, { refresh = true } = {},
): Promise<Result<T>> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path.at(-1) ?? "")] ??= i.message;
    return { ok: false, error: parsed.error.issues[0].message, fields };
  }
  try {
    const data = await handler(parsed.data, user);
    if (refresh) revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Något gick fel hos oss. Försök igen." };
  }
}
