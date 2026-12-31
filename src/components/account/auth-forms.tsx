"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { z } from "zod";
import { authClient, authMessage } from "@/lib/auth-client";
import * as s from "@/lib/schemas";
import { Button } from "../ui/button";
import { TextField } from "../ui/form";

type Errors = Record<string, string>;
/** Validerar med samma zod-regler som servern. */
function check<S extends z.ZodRawShape>(schema: z.ZodObject<S>, form: HTMLFormElement) {
  const r = schema.safeParse(Object.fromEntries(new FormData(form)));
  if (r.success) return { data: r.data, errors: {} as Errors };
  const errors: Errors = {};
  for (const i of r.error.issues) errors[String(i.path[0])] ??= i.message;
  return { data: null, errors };
}

export const Problem = ({ text }: { text: string }) => (text ? <p role="alert" className="rounded-xl bg-neg/10 px-4 py-3 text-neg">{text}</p> : null);
const link = "font-semibold text-brand underline underline-offset-4";

function GoogleButton({ onError }: { onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="soft" className="w-full" disabled={busy} onClick={async () => {
        setBusy(true);
        const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/oversikt", errorCallbackURL: "/logga-in" });
        if (error) { onError(authMessage(error)); setBusy(false); }
      }}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.6c-.1 1.100-.9 2.700-2.500 3.800l3.800 2.900c2.300-2.100 3.600-5.200 3.600-8.600z"/><path fill="#34A853" d="M12 24c3.200 0 6-1.100 7.900-2.900L16.100 18c-1 .7-2.400 1.200-4.100 1.200-3.200 0-5.800-2.100-6.800-5l-3.900 3C3.300 21.300 7.300 24 12 24z"/><path fill="#FBBC05" d="M5.200 14.300c-.2-.7-.4-1.500-.4-2.300s.1-1.600.4-2.300l-3.900-3C.5 8.300 0 10.100 0 12s.5 3.700 1.300 5.300z"/><path fill="#EA4335" d="M12 4.700c2.300 0 3.800 1 4.700 1.800L20 3.200C18 1.200 15.200 0 12 0 7.300 0 3.300 2.700 1.300 6.700l3.900 3c1-3 3.600-5 6.800-5z"/></svg>
        Fortsätt med Google
      </Button>
      <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">eller med e-post</p>
    </>
  );
}

export function SignInForm({ google, linkError }: { google: boolean; linkError?: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  return (
    <div className="grid gap-5">
      <h1 className="text-3xl">Logga in</h1>
      {problem ? <Problem text={problem} /> : linkError}
      {google && <GoogleButton onError={setProblem} />}
      <form noValidate className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const { data, errors } = check(s.signIn, e.currentTarget);
        setErrors(errors); setProblem("");
        if (data) start(async () => {
          const { error } = await authClient.signIn.email({ ...data, callbackURL: "/oversikt" });
          if (error) setProblem(authMessage(error));
          else { router.push("/oversikt"); router.refresh(); }
        });
      }}>
        <TextField label="E-post" name="email" type="email" autoComplete="email" error={errors.email} />
        <TextField label="Lösenord" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <Link href="/glomt-losenord" className={`${link} justify-self-start text-sm`}>Glömt lösenordet?</Link>
        <Button type="submit" disabled={pending}>{pending ? "Loggar in …" : "Logga in"}</Button>
      </form>
      <p className="text-muted">Har du inget konto? <Link href="/skapa-konto" className={link}>Skapa konto</Link></p>
    </div>
  );
}

export function SignUpForm({ google }: { google: boolean }) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [sentTo, setSentTo] = useState("");
  if (sentTo) return <Sent title="Kolla din inkorg" text={`Vi har skickat en länk till ${sentTo}. Klicka på den så är kontot klart. Har du redan ett konto med adressen kan du logga in direkt.`} />;
  return (
    <div className="grid gap-5">
      <h1 className="text-3xl">Skapa konto</h1>
      <Problem text={problem} />
      {google && <GoogleButton onError={setProblem} />}
      <form noValidate className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const { data, errors } = check(s.signUp, e.currentTarget);
        setErrors(errors); setProblem("");
        if (data) start(async () => {
          const { error } = await authClient.signUp.email({ ...data, callbackURL: "/oversikt" });
          if (error) setProblem(authMessage(error));
          else setSentTo(data.email);
        });
      }}>
        <TextField label="Namn" name="name" autoComplete="name" error={errors.name} />
        <TextField label="E-post" name="email" type="email" autoComplete="email" error={errors.email} />
        <TextField label="Lösenord" name="password" type="password" autoComplete="new-password" hint="Minst 10 tecken." error={errors.password} />
        <Button type="submit" disabled={pending}>{pending ? "Skapar konto …" : "Skapa konto"}</Button>
      </form>
      <p className="text-muted">Har du redan ett konto? <Link href="/logga-in" className={link}>Logga in</Link></p>
    </div>
  );
}

export function ForgotForm() {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [sentTo, setSentTo] = useState("");
  if (sentTo) return <Sent title="Kolla din inkorg" text={`Om ${sentTo} har ett konto hos oss kommer det strax ett mejl med en länk. Den gäller i en timme.`} />;
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const { data, errors } = check(s.onlyEmail, e.currentTarget);
      setErrors(errors); setProblem("");
      if (data) start(async () => {
        const { error } = await authClient.requestPasswordReset({ ...data, redirectTo: "/aterstall-losenord" });
        if (error) setProblem(authMessage(error)); else setSentTo(data.email);
      });
    }}>
      <h1 className="text-3xl">Glömt lösenordet?</h1>
      <p className="text-muted">Skriv din e-postadress så skickar vi en länk där du väljer ett nytt.</p>
      <Problem text={problem} />
      <TextField label="E-post" name="email" type="email" autoComplete="email" error={errors.email} />
      <Button type="submit" disabled={pending}>{pending ? "Skickar …" : "Skicka länken"}</Button>
      <Link href="/logga-in" className={`${link} justify-self-start`}>Tillbaka till inloggningen</Link>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState(false);
  if (done) return <Sent title="Lösenordet är bytt" text="Logga in med ditt nya lösenord. Vi har loggat ut dig på alla andra enheter." action="Logga in" />;
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const { data, errors } = check(s.newPassword, e.currentTarget);
      setErrors(errors); setProblem("");
      if (data) start(async () => {
        const { error } = await authClient.resetPassword({ newPassword: data.password, token });
        if (error) setProblem(authMessage(error)); else setDone(true);
      });
    }}>
      <h1 className="text-3xl">Välj ett nytt lösenord</h1>
      <Problem text={problem} />
      <TextField label="Nytt lösenord" name="password" type="password" autoComplete="new-password" hint="Minst 10 tecken." error={errors.password} />
      <Button type="submit" disabled={pending}>{pending ? "Sparar …" : "Spara lösenordet"}</Button>
    </form>
  );
}

export function Sent({ title, text, action = "Till inloggningen", href = "/logga-in" }: { title: string; text: string; action?: string; href?: string }) {
  return (
    <div className="grid gap-4" role="status">
      <h1 className="text-3xl">{title}</h1>
      <p className="text-muted">{text}</p>
      <Link href={href} className={`${link} justify-self-start`}>{action}</Link>
    </div>
  );
}
