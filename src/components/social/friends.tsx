"use client";
import { CalendarDays, ChartColumn, HeartHandshake, Landmark, MessageCircle, UserMinus, UserPlus, WalletCards } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { acceptFriend, removeFriend, sendFriendRequest, setShare } from "@/server/social-actions";
import type { Friend, PublicUser } from "@/server/friends";
import { Avatar } from "../ui/avatar";
import { Button, buttonClass } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Switch, TextField } from "../ui/form";
import { useAction } from "../use-action";

export function AddFriend() {
  const [pending, run] = useAction();
  const [who, setWho] = useState("");
  const [error, setError] = useState("");
  return (
    <form noValidate className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      setError("");
      run(() => sendFriendRequest({ who }), { onError: (r) => setError(r.error), onOk: () => setWho(""), done: "Klart! Ni syns här när förfrågan är besvarad." });
    }}>
      <TextField label="Användarnamn eller e-post" autoComplete="off" autoCapitalize="none" value={who} onChange={(e) => setWho(e.target.value)} error={error} hint="Skriv hela namnet eller adressen." />
      <Button type="submit" disabled={pending} className="justify-self-start"><UserPlus />Skicka förfrågan</Button>
    </form>
  );
}

const Who = ({ user }: { user: PublicUser }) => <><Avatar user={user} /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-sm text-muted">@{user.username}</p></div></>;

export function Requests({ incoming, outgoing }: Record<"incoming" | "outgoing", { id: string; user: PublicUser }[]>) {
  const [pending, run] = useAction();
  return (
    <ul className="divide-y">
      {incoming.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><Who user={r.user} />
          <div className="flex gap-2"><Button className="min-h-10 px-4" disabled={pending} onClick={() => run(() => acceptFriend({ id: r.id }), { done: `Du och ${r.user.name} är vänner nu.` })}>Acceptera</Button><Button variant="ghost" className="min-h-10 px-3" disabled={pending} onClick={() => run(() => removeFriend({ id: r.id }))}>Avböj</Button></div>
        </li>
      ))}
      {outgoing.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><Who user={r.user} /><span className="text-sm text-muted">Väntar på svar</span><Button variant="ghost" className="min-h-10 px-3" disabled={pending} onClick={() => run(() => removeFriend({ id: r.id }))}>Ångra</Button></li>)}
    </ul>
  );
}

export function FriendCard({ friend: f }: { friend: Friend }) {
  const [pending, run] = useAction();
  const [confirm, setConfirm] = useState(false);
  const toggle = (what: "budget" | "calendar" | "loans", on: boolean) => run(() => setShare({ friendId: f.id, what, on }));
  const small = buttonClass("soft", "min-h-10 px-4");
  const q = `?van=${encodeURIComponent(f.username)}`;
  return (
    <li className="card">
      <div className="flex items-center gap-3"><Who user={f} /><Link href={`/chatt/${f.username}`} className={small}><MessageCircle />Chatta</Link></div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="mb-1 text-base">Du delar</h3>
          <Switch label="Budget och statistik" hint="Lön, inkomster, utgifter och lån, även i din önskade budget" checked={f.given.budget} disabled={pending} onChange={(v) => toggle("budget", v)} />
          <Switch label="Lån" hint={f.given.budget ? "Ingår när du delar budgeten" : "Bara lånen, inte lön eller andra utgifter"} checked={f.given.loans} disabled={pending || f.given.budget} onChange={(v) => toggle("loans", v)} />
          <Switch label="Kalender" checked={f.given.calendar} disabled={pending} onChange={(v) => toggle("calendar", v)} />
        </div>
        <div>
          <h3 className="mb-2 text-base">Delas med dig</h3>
          {f.received.loans || f.received.calendar ? (
            <div className="flex flex-wrap gap-2">
              {f.received.budget && <><Link href={`/budget?ihop=${encodeURIComponent(f.username)}`} className={small}><HeartHandshake />Tillsammans</Link><Link href={`/budget${q}`} className={small}><WalletCards />Budget</Link><Link href={`/statistik${q}`} className={small}><ChartColumn />Statistik</Link></>}
              {f.received.loans && <Link href={`/lan${q}`} className={small}><Landmark />Lån</Link>}
              {f.received.calendar && <Link href={`/kalender${q}`} className={small}><CalendarDays />Kalender</Link>}
            </div>
          ) : <p className="text-muted">Inget just nu.</p>}
        </div>
      </div>
      <button type="button" onClick={() => setConfirm(true)} className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-muted hover:text-neg"><UserMinus className="size-4" />Ta bort vän</button>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Ta bort ${f.name}?`}>
        <p className="mb-5">Ni slutar se det ni delar och kan inte chatta längre. Meddelandena finns kvar om ni blir vänner igen.</p>
        <div className="flex gap-2"><Button variant="danger" disabled={pending} onClick={() => run(() => removeFriend({ id: f.friendshipId }), { done: `${f.name} är borttagen.` })}>Ta bort vän</Button><Button variant="ghost" onClick={() => setConfirm(false)}>Behåll</Button></div>
      </Dialog>
    </li>
  );
}
