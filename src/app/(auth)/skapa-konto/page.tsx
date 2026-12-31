import type { Metadata } from "next";
import { SignUpForm } from "@/components/account/auth-forms";
import { googleEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "Skapa konto" };
export default function Page() { return <SignUpForm google={googleEnabled} />; }
