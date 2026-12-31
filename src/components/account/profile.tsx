"use client";
import { Monitor, Moon, Sun, Trash2, Upload } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { authClient, authMessage } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import * as s from "@/lib/schemas";
import { createPassword, deleteOwnAccount, removeAvatar, saveAvatar, saveProfile } from "@/server/account-actions";
import type { CurrentUser } from "@/server/session";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { TextField } from "../ui/form";
import { useAction } from "../use-action";

/** Skalar ner bilden i webbläsaren, så att även stora mobilfoton går snabbt att ladda upp. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(512, size);
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Tom bild"))), "image/jpeg", 0.9));
}

export function AvatarForm({ user }: { user: CurrentUser }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, run] = useAction();
  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar user={user} className="size-24 text-3xl" />
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Välj profilbild" onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const blob = await shrink(file).catch(() => null);
          if (!blob) { toast.error("Filen gick inte att läsa som en bild. Prova JPG eller PNG."); return; }
          const form = new FormData();
          form.set("file", new File([blob], "bild.jpg", { type: "image/jpeg" }));
          run(() => saveAvatar(form), { done: "Profilbilden är sparad." });
        }} />
        <Button variant="soft" disabled={pending} onClick={() => input.current?.click()}><Upload />{user.image ? "Byt bild" : "Ladda upp bild"}</Button>
        {user.image && <Button variant="ghost" disabled={pending} onClick={() => run(() => removeAvatar(), { done: "Profilbilden är borttagen." })}><Trash2 />Ta bort</Button>}
      </div>
    </div>
  );
}

export function ProfileForm({ user }: { user: CurrentUser }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget));
      setErrors({});
      run(() => saveProfile({ ...f, payday: Number(f.payday) }), { done: "Profilen är sparad.", onError: (r) => setErrors(r.fields ?? (r.error.startsWith("Användarnamnet") ? { username: r.error } : {})) });
    }}>
      <TextField label="Namn" name="name" autoComplete="name" defaultValue={user.name} error={errors.name} />
      <TextField label="Användarnamn" name="username" autoComplete="username" autoCapitalize="none" defaultValue={user.username} error={errors.username} hint="Så hittar dina vänner dig." />
      <TextField label="Lönedag" name="payday" type="number" min={1} max={31} defaultValue={user.payday} error={errors.payday} hint="Hamnar dagen på en helg räknar vi med fredagen innan." />
      <Button type="submit" disabled={pending} className="justify-self-start">Spara</Button>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <p role="status">Vi har skickat ett mejl till <strong>{email}</strong>. Godkänn bytet där, så får du sedan en länk till den nya adressen. Bytet sker när du klickat på båda.</p>;
  return (
    <form noValidate className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      const r = s.onlyEmail.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
      if (!r.success) return setError(r.error.issues[0].message);
      if (r.data.email === email) return setError("Det är redan din adress.");
      setError("");
      start(async () => {
        const { error } = await authClient.changeEmail({ newEmail: r.data.email, callbackURL: "/profil" });
        if (error) setError(authMessage(error)); else setSent(true);
      });
    }}>
      <p>Du loggar in med <strong>{email}</strong>.</p>
      <TextField label="Ny e-postadress" name="email" type="email" autoComplete="email" error={error} />
      <Button type="submit" disabled={pending} className="justify-self-start">Byt e-postadress</Button>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form ref={form} noValidate className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      const r = s.newPassword.safeParse(f);
      if (hasPassword && !f.current) return setErrors({ current: "Skriv ditt nuvarande lösenord." });
      if (!r.success) return setErrors({ password: r.error.issues[0].message });
      setErrors({});
      start(async () => {
        if (hasPassword) {
          const { error } = await authClient.changePassword({ currentPassword: f.current, newPassword: f.password, revokeOtherSessions: true });
          if (error) return setErrors({ [error.code === "INVALID_PASSWORD" ? "current" : "password"]: authMessage(error) });
        } else {
          const result = await createPassword({ password: f.password });
          if (!result.ok) return setErrors({ password: result.error });
        }
        toast.success("Lösenordet är sparat.");
        form.current?.reset();
      });
    }}>
      {hasPassword ? <TextField label="Nuvarande lösenord" name="current" type="password" autoComplete="current-password" error={errors.current} /> : <p>Du loggar in med Google. Skapa ett lösenord om du även vill kunna logga in med e-post.</p>}
      <TextField label="Nytt lösenord" name="password" type="password" autoComplete="new-password" hint="Minst 10 tecken." error={errors.password} />
      <Button type="submit" disabled={pending} className="justify-self-start">{hasPassword ? "Byt lösenord" : "Skapa lösenord"}</Button>
    </form>
  );
}

const noop = () => () => {};
export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  // Valet finns bara i webbläsaren, så det markeras först när sidan har laddat där.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return (
    <div role="group" aria-label="Utseende" className="grid grid-cols-3 gap-2">
      {([["light", "Ljust", Sun], ["dark", "Mörkt", Moon], ["system", "Som enheten", Monitor]] as const).map(([value, label, Icon]) => (
        <button key={value} type="button" aria-pressed={ready && theme === value} onClick={() => setTheme(value)} className={cn("grid min-h-20 place-items-center content-center gap-1.5 rounded-2xl border text-sm font-semibold", ready && theme === value ? "border-brand bg-brand text-on-brand" : "bg-sunken hover:border-brand")}><Icon className="size-5" />{label}</button>
      ))}
    </div>
  );
}

export function DeleteAccount({ username, hasPassword }: { username: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [gone, setGone] = useState(false);
  const [pending, run] = useAction();
  return (
    <>
      <Button variant="danger" onClick={() => { setError(""); setOpen(true); }}><Trash2 />Ta bort mitt konto</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Ta bort ditt konto?">
        <form noValidate className="grid gap-5" onSubmit={(e) => {
          e.preventDefault();
          const confirm = String(new FormData(e.currentTarget).get("confirm"));
          setError("");
          run(() => deleteOwnAccount({ confirm }), {
            onError: (r) => setError(r.error),
            onOk: async () => {
              setGone(true);
              // Rensar inloggningskakan. Hel omladdning, så att inget av det gamla ligger kvar i minnet.
              await authClient.signOut().catch(() => null);
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/logga-in?borttaget=1");
            },
          });
        }}>
          <p>Din budget, dina lån, din kalender, dina vänner och alla chattmeddelanden raderas, även hos dem du chattat med. <strong>Det går inte att ångra.</strong></p>
          {hasPassword
            ? <TextField label="Skriv ditt lösenord för att bekräfta" name="confirm" type="password" autoComplete="current-password" error={error} />
            : <TextField label={`Skriv ditt användarnamn, ${username}, för att bekräfta`} name="confirm" autoComplete="off" autoCapitalize="none" error={error} />}
          <div className="flex flex-wrap gap-2"><Button type="submit" variant="danger" disabled={pending || gone}><Trash2 />{pending || gone ? "Tar bort …" : "Ta bort för alltid"}</Button><Button variant="ghost" onClick={() => setOpen(false)}>Behåll kontot</Button></div>
        </form>
      </Dialog>
    </>
  );
}
