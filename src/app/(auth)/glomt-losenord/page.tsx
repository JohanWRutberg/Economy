import type { Metadata } from "next";
import { ForgotForm } from "@/components/account/auth-forms";

export const metadata: Metadata = { title: "Glömt lösenord" };
export default function Page() { return <ForgotForm />; }
