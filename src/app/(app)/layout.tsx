import { Suspense } from "react";
import { Nav } from "@/components/shell/nav";
import { getBadges } from "@/server/chat";
import { requireUser } from "@/server/session";

async function UserNav() {
  const user = await requireUser();
  const { messages, requests, latest } = await getBadges(user.id);
  return <Nav user={user} badges={{ messages, requests, latest }} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#innehall" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand focus:px-4 focus:py-2 focus:text-on-brand">Hoppa till innehållet</a>
      <Suspense fallback={<div className="h-18" />}><UserNav /></Suspense>
      <main id="innehall" className="mx-auto max-w-7xl px-4 pt-4 pb-32 sm:px-6 lg:pb-16">{children}</main>
    </>
  );
}
