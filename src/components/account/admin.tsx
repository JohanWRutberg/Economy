"use client";
import { KeyRound, Pencil, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { adminDeleteUser, adminSaveUser, adminSendReset } from "@/server/admin-actions";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, Switch, TextField } from "../ui/form";
import { useAction } from "../use-action";

export type AdminUser = { id: string; name: string; username: string; email: string; image: string | null; role: "USER" | "ADMIN"; blocked: boolean; emailVerified: boolean; created: string };

export function UserTable({ users, meId }: { users: AdminUser[]; meId: string }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const q = query.trim().toLowerCase();
  const shown = users.filter((u) => !q || [u.name, u.username, u.email].some((v) => v.toLowerCase().includes(q)));
  return (
    <div className="card">
      <div className="relative mb-4 max-w-sm"><Search className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" aria-hidden /><input type="search" aria-label="Sök användare" placeholder="Sök namn eller e-post" className="input pl-11" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      <ul className="divide-y">
        {shown.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
            <Avatar user={u} />
            <div className="min-w-0 flex-1 basis-48"><p className="truncate font-semibold">{u.name}{u.id === meId && <span className="font-normal text-muted"> (du)</span>}</p><p className="truncate text-sm text-muted">@{u.username} · {u.email}</p></div>
            <p className="text-sm text-muted">{u.blocked ? <span className="font-semibold text-neg">Spärrad</span> : !u.emailVerified ? "E-post ej bekräftad" : `Med sedan ${u.created}`}</p>
            <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", u.role === "ADMIN" ? "bg-brand text-on-brand" : "bg-sunken")}>{u.role === "ADMIN" ? "Admin" : "User"}</span>
            <Button variant="soft" className="min-h-10 px-4" aria-label={`Ändra ${u.name}`} onClick={() => setEditing(u)}><Pencil />Ändra</Button>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="text-muted">Ingen användare matchar ”{query}”.</p>}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.name ?? ""}>{editing && <EditUser user={editing} self={editing.id === meId} onDone={() => setEditing(null)} />}</Dialog>
    </div>
  );
}

function EditUser({ user, self, onDone }: { user: AdminUser; self: boolean; onDone: () => void }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [role, setRole] = useState(user.role);
  const [blocked, setBlocked] = useState(user.blocked);
  const [confirming, setConfirming] = useState(false);
  if (confirming) return (
    <div>
      <p className="mb-5">Kontot för <strong>{user.name}</strong> tas bort med budget, kalender och meddelanden. Det går inte att ångra.</p>
      <div className="flex flex-wrap gap-2"><Button variant="danger" disabled={pending} onClick={() => run(() => adminDeleteUser({ id: user.id }), { done: `${user.name} är borttagen.`, onOk: onDone })}><Trash2 />Ta bort kontot</Button><Button variant="ghost" onClick={() => setConfirming(false)}>Behåll</Button></div>
    </div>
  );
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget));
      run(() => adminSaveUser({ ...f, id: user.id, role, blocked }), { done: "Användaren är sparad.", onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
    }}>
      <TextField label="Namn" name="name" autoComplete="off" defaultValue={user.name} error={errors.name} />
      <TextField label="Användarnamn" name="username" autoComplete="off" autoCapitalize="none" defaultValue={user.username} error={errors.username} />
      <TextField label="E-post" name="email" type="email" autoComplete="off" defaultValue={user.email} error={errors.email} hint={self ? undefined : "En ny adress måste bekräftas vid nästa inloggning."} />
      {self ? <p className="text-sm text-muted">Du kan inte ändra din egen roll. Be en annan admin.</p> : <>
        <Segmented legend="Roll" value={role} onChange={setRole} options={[{ value: "USER", label: "User" }, { value: "ADMIN", label: "Admin" }]} />
        <Switch label="Spärra kontot" hint="Personen loggas ut och kan inte logga in." checked={blocked} onChange={setBlocked} />
      </>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>Spara</Button>
        <Button variant="soft" disabled={pending} onClick={() => run(() => adminSendReset({ id: user.id }), { done: `Ett mejl är skickat till ${user.email}.` })}><KeyRound />Skicka lösenordslänk</Button>
        {!self && <Button variant="danger" disabled={pending} onClick={() => setConfirming(true)}><Trash2 />Ta bort</Button>}
      </div>
    </form>
  );
}
