"use server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import * as s from "@/lib/schemas";
import { run, UserError } from "./action";
import type { CurrentUser } from "./session";

function assertAdmin(user: CurrentUser) {
  if (user.role !== "ADMIN") throw new UserError("Det här kräver administratörsrättigheter.");
}

export async function adminSaveUser(input: unknown) {
  return run(s.adminUser, input, async ({ id, ...data }, me) => {
    assertAdmin(me);
    if (id === me.id && (data.role !== "ADMIN" || data.blocked)) throw new UserError("Du kan inte spärra dig själv eller ta bort din egen adminroll.");
    const clash = await db.user.findFirst({ where: { username: data.username, NOT: { id } }, select: { id: true } });
    if (clash) throw new UserError("Användarnamnet är upptaget.");
    const [{ count }] = await db.$transaction([
      db.user.updateMany({ where: { id }, data }),
      // Spärrade loggas ut direkt.
      ...(data.blocked ? [db.session.deleteMany({ where: { userId: id } })] : []),
    ]);
    if (!count) throw new UserError("Användaren finns inte längre.");
  });
}

export async function adminDeleteUser(input: unknown) {
  return run(s.byId, input, async ({ id }, me) => {
    assertAdmin(me);
    if (id === me.id) throw new UserError("Ditt eget konto tar du bort under Min profil.");
    await db.user.deleteMany({ where: { id } });
  });
}

export async function adminSendReset(input: unknown) {
  return run(s.byId, input, async ({ id }, me) => {
    assertAdmin(me);
    const user = await db.user.findUnique({ where: { id }, select: { email: true } });
    if (!user) throw new UserError("Användaren finns inte längre.");
    await auth.api.requestPasswordReset({ body: { email: user.email, redirectTo: "/aterstall-losenord" } });
  }, { refresh: false });
}
