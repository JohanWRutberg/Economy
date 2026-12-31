import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-content-center gap-4 p-6">
      <h1 className="text-3xl">Den här sidan finns inte</h1>
      <p className="text-muted">Länken kan vara gammal eller felskriven.</p>
      <Link href="/" className={buttonClass("primary", "justify-self-start")}>Till startsidan</Link>
    </main>
  );
}
