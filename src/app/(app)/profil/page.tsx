import type { Metadata } from "next";
import { AvatarForm, EmailForm, PasswordForm, ProfileForm, ThemeChoice } from "@/components/account/profile";
import { PageHeader } from "@/components/shell/page";
import { RoleBadge } from "@/components/ui/role-badge";
import { db } from "@/lib/db";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Min profil" };

export default async function ProfilePage() {
  const me = await requireUser();
  const credential = await db.account.findFirst({ where: { userId: me.id, providerId: "credential" }, select: { id: true } });
  return (
    <>
      <PageHeader title="Min profil" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="om" className="card grid gap-6"><div className="flex items-center justify-between gap-3"><h2 id="om" className="text-xl">Om dig</h2><RoleBadge role={me.role} /></div><AvatarForm user={me} /><ProfileForm user={me} /></section>
        <div className="grid gap-5">
          <section aria-labelledby="tema" className="card"><h2 id="tema" className="mb-4 text-xl">Utseende</h2><ThemeChoice /></section>
          <section aria-labelledby="epost" className="card"><h2 id="epost" className="mb-4 text-xl">E-post</h2><EmailForm key={me.email} email={me.email} /></section>
          <section aria-labelledby="losen" className="card"><h2 id="losen" className="mb-4 text-xl">Lösenord</h2><PasswordForm hasPassword={Boolean(credential)} /></section>
        </div>
      </div>
    </>
  );
}
