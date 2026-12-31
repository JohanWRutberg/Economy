import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";

export type CurrentUser = {
  id: string; name: string; username: string; email: string;
  image: string | null; role: "USER" | "ADMIN"; payday: number;
};

/** Läser användaren från databasen vid varje anrop, så att roll och spärr slår igenom direkt. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.blocked) return null;
  const u = session.user;
  return { id: u.id, name: u.name, username: u.username!, email: u.email, image: u.image ?? null, role: u.role as CurrentUser["role"], payday: u.payday ?? 25 };
});

export async function requireUser() {
  return (await getUser()) ?? redirect("/logga-in");
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/oversikt");
  return user;
}
