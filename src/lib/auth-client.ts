"use client";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Fel e-post eller lösenord.",
  EMAIL_NOT_VERIFIED: "Bekräfta din e-post först. Vi har skickat en ny länk till dig.",
  INVALID_PASSWORD: "Det nuvarande lösenordet stämmer inte.",
  INVALID_TOKEN: "Länken har gått ut eller redan använts. Be om en ny.",
  PASSWORD_TOO_SHORT: "Lösenordet behöver minst 10 tecken.",
  SESSION_EXPIRED: "Logga ut och in igen, och försök sedan på nytt.",
  SESSION_NOT_FRESH: "Logga ut och in igen, och försök sedan på nytt.",
  BLOCKED: "Kontot är spärrat. Kontakta en administratör.",
};

export function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return "För många försök. Vänta en liten stund och försök igen.";
  return MESSAGES[error.code ?? ""] ?? "Något gick fel. Försök igen.";
}
