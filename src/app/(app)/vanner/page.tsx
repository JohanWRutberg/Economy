import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page";
import { AddFriend, FriendCard, Requests } from "@/components/social/friends";
import { getFriends } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Vänner" };

export default async function FriendsPage() {
  const me = await requireUser();
  const { friends, incoming, outgoing } = await getFriends(me.id);
  return (
    <>
      <PageHeader title="Vänner" />
      <div className="grid items-start gap-5 lg:grid-cols-[21rem_1fr]">
        <div className="grid gap-5">
          <section aria-labelledby="ny" className="card"><h2 id="ny" className="mb-4 text-xl">Lägg till en vän</h2><AddFriend /><p className="mt-4 text-sm text-muted">Ditt användarnamn är <strong className="text-ink">@{me.username}</strong>.</p></section>
          {incoming.length + outgoing.length > 0 && <section aria-labelledby="fragor" className="card"><h2 id="fragor" className="mb-1 text-xl">Förfrågningar</h2><Requests incoming={incoming} outgoing={outgoing} /></section>}
        </div>
        {friends.length ? <ul aria-label="Dina vänner" className="grid gap-5">{friends.map((f) => <FriendCard key={f.id} friend={f} />)}</ul> : (
          <div className="card"><h2 className="text-xl">Inga vänner än</h2><p className="mt-2 max-w-prose text-muted">När någon har accepterat din förfrågan kan ni chatta. Du bestämmer själv om personen får se din budget, dina lån eller din kalender, och inget delas förrän du slår på det.</p></div>
        )}
      </div>
    </>
  );
}
