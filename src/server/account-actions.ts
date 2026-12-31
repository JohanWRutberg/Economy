"use server";
import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import sharp from "sharp";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import * as s from "@/lib/schemas";
import { type Result, run, UserError } from "./action";
import { requireUser } from "./session";

const usernameTaken = async (username: string, exceptId: string) =>
  Boolean(await db.user.findFirst({ where: { username, NOT: { id: exceptId } }, select: { id: true } }));

export async function saveProfile(input: unknown) {
  return run(s.profile, input, async (data, user) => {
    if (await usernameTaken(data.username, user.id)) throw new UserError("Användarnamnet är upptaget.");
    await db.user.update({ where: { id: user.id }, data });
  });
}

/** För konton som skapats med Google och saknar lösenord. */
export async function createPassword(input: unknown) {
  return run(s.newPassword, input, async ({ password }, user) => {
    const existing = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } });
    if (existing) throw new UserError("Kontot har redan ett lösenord.");
    await auth.api.setPassword({ body: { newPassword: password }, headers: await headers() });
  });
}

export async function saveAvatar(form: FormData): Promise<Result> {
  const user = await requireUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Välj en bild först." };
  if (file.size > 900_000) return { ok: false, error: "Bilden är för stor." };
  let data: Uint8Array<ArrayBuffer>;
  try {
    // Omkodning tar bort metadata (som plats) och garanterar att det är en bild.
    data = new Uint8Array(await sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000 }).rotate().resize(256, 256, { fit: "cover" }).webp({ quality: 82 }).toBuffer());
  } catch {
    return { ok: false, error: "Filen gick inte att läsa som en bild. Prova JPG eller PNG." };
  }
  await db.$transaction([
    db.avatar.upsert({ where: { userId: user.id }, update: { data }, create: { userId: user.id, data } }),
    db.user.update({ where: { id: user.id }, data: { image: `/api/avatar/${user.id}?v=${Date.now()}` } }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

export async function removeAvatar(): Promise<Result> {
  const user = await requireUser();
  await db.$transaction([db.avatar.deleteMany({ where: { userId: user.id } }), db.user.update({ where: { id: user.id }, data: { image: null } })]);
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/** Tar bort mitt konto med allt som hör till det. Kräver lösenord, eller användarnamnet om kontot bara har Google. */
export async function deleteOwnAccount(input: unknown) {
  return run(s.deleteAccount, input, async ({ confirm }, user) => {
    const credential = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } });
    if (credential) {
      const ok = await auth.api.verifyPassword({ body: { password: confirm }, headers: await headers() }).then(() => true, (e) => {
        if (e instanceof APIError) return false;
        throw e;
      });
      if (!ok) throw new UserError("Lösenordet stämmer inte.");
    } else if (confirm.trim().toLowerCase().replace(/^@/, "") !== user.username) {
      throw new UserError("Användarnamnet stämmer inte.");
    }
    if (user.role === "ADMIN") {
      const [admins, others] = await Promise.all([db.user.count({ where: { role: "ADMIN", NOT: { id: user.id } } }), db.user.count({ where: { NOT: { id: user.id } } })]);
      if (others && !admins) throw new UserError("Du är den enda admin. Gör någon annan till admin först.");
    }
    await db.user.delete({ where: { id: user.id } });
  }, { refresh: false });
}
