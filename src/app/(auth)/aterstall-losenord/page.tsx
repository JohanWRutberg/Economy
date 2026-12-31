import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm, Sent } from "@/components/account/auth-forms";

export const metadata: Metadata = { title: "Nytt lösenord" };
type Props = { searchParams: Promise<{ token?: string; error?: string }> };

async function Content({ searchParams }: Props) {
  const { token, error } = await searchParams;
  if (!token || error) return <Sent title="Länken fungerar inte längre" text="Den har gått ut eller redan använts. Be om en ny så skickar vi den direkt." action="Skicka en ny länk" href="/glomt-losenord" />;
  return <ResetForm token={token} />;
}
export default function Page(props: Props) {
  return <Suspense fallback={null}><Content {...props} /></Suspense>;
}
