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
    const clash = await db.user.findFirst({ where: { NOT: { id }, OR: [{ email: data.email }, { username: data.username }] }, select: { email: true } });
    if (clash) throw new UserError(clash.email === data.email ? "E-postadressen används av ett annat konto." : "Användarnamnet är upptaget.");
    const before = await db.user.findUnique({ where: { id }, select: { email: true } });
    if (!before) throw new UserError("Användaren finns inte längre.");
    // Ny adress måste bekräftas av den som äger den. Spärrade loggas ut direkt.
    const emailChanged = before.email !== data.email;
    await db.$transaction([
      db.user.update({ where: { id }, data: { ...data, ...(emailChanged && id !== me.id ? { emailVerified: false } : {}) } }),
      ...(data.blocked || (emailChanged && id !== me.id) ? [db.session.deleteMany({ where: { userId: id } })] : []),
    ]);
  });
}

export async function adminDeleteUser(input: unknown) {
  return run(s.byId, input, async ({ id }, me) => {
    assertAdmin(me);
    if (id === me.id) throw new UserError("Du kan inte ta bort ditt eget konto här.");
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
