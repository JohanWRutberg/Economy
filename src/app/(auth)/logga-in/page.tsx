import type { Metadata } from "next";
import { Suspense } from "react";
import { Problem, SignInForm } from "@/components/account/auth-forms";
import { googleEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "Logga in" };

const ERRORS: Record<string, string> = {
  BLOCKED: "Kontot är spärrat. Kontakta en administratör.",
  account_not_linked: "Det finns redan ett konto med den adressen. Logga in med lösenord först.",
  TOKEN_EXPIRED: "Länken har gått ut. Logga in så skickar vi en ny.",
  INVALID_TOKEN: "Länken har gått ut eller redan använts. Logga in så skickar vi en ny.",
};

async function LinkError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return error ? <Problem text={ERRORS[error] ?? "Inloggningen avbröts. Försök igen."} /> : null;
}
export default function Page(props: { searchParams: Promise<{ error?: string }> }) {
  // Formuläret ligger utanför Suspense. Annars byts det ut medan man skriver.
  return <SignInForm google={googleEnabled} linkError={<Suspense fallback={null}><LinkError {...props} /></Suspense>} />;
}
