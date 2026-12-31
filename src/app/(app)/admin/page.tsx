import type { Metadata } from "next";
import { UserTable } from "@/components/account/admin";
import { PageHeader } from "@/components/shell/page";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/session";

export const metadata: Metadata = { title: "Användare" };

export default async function AdminPage() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, username: true, email: true, image: true, role: true, blocked: true, emailVerified: true, createdAt: true } });
  const date = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Stockholm" });
  return (
    <>
      <PageHeader title="Användare"><p className="text-muted">{users.length} {users.length === 1 ? "konto" : "konton"}. Du ser aldrig andras budget härifrån.</p></PageHeader>
      <UserTable meId={me.id} users={users.map(({ createdAt, ...u }) => ({ ...u, created: date.format(createdAt) }))} />
    </>
  );
}
