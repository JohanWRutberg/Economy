import "server-only";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import { env, googleEnabled } from "./env";
import { sendMail } from "./mail";
import { freeUsername } from "./username";

export const auth = betterAuth({
  appName: "Economy",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  // Namn, bild och användarnamn ändras bara via våra egna, validerade åtgärder.
  disabledPaths: ["/update-user"],
  user: {
    additionalFields: {
      username: { type: "string", required: false, input: false },
      role: { type: "string", required: false, input: false },
      blocked: { type: "boolean", required: false, input: false },
      payday: { type: "number", required: false, input: false },
    },
    changeEmail: {
      enabled: true,
      // Först godkänner man från den nuvarande adressen, sedan bekräftas den nya.
      sendChangeEmailConfirmation: ({ user, newEmail, url }) =>
        sendMail({
          to: user.email, name: user.name, url,
          subject: "Godkänn byte av e-postadress",
          text: `Du vill byta din inloggning till ${newEmail}. Godkänn bytet här, så skickar vi ett sista mejl till den nya adressen.`,
          button: "Godkänn bytet",
        }),
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) =>
      sendMail({
        to: user.email, name: user.name, url,
        subject: "Välj ett nytt lösenord",
        text: "Klicka på knappen för att välja ett nytt lösenord. Länken gäller i en timme.",
        button: "Välj nytt lösenord",
      }),
  },
  emailVerification: {
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: ({ user, url }) =>
      sendMail({
        to: user.email, name: user.name, url,
        subject: "Bekräfta din e-postadress",
        text: "Bekräfta adressen så är ditt konto klart att använda. Länken gäller i en timme.",
        button: "Bekräfta adressen",
      }),
  },
  socialProviders: googleEnabled
    ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET!, prompt: "select_account" } }
    : {},
  // I databasen, så att gränsen även gäller när sidan körs på flera servrar.
  rateLimit: { storage: "database" },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: { ...user, username: await freeUsername(user.name), role: env.ADMIN_EMAILS.includes(user.email.toLowerCase()) ? "ADMIN" : "USER" },
        }),
      },
    },
    session: {
      create: {
        before: async (session) => {
          const user = await db.user.findUnique({ where: { id: session.userId }, select: { blocked: true } });
          if (user?.blocked) throw new APIError("FORBIDDEN", { code: "BLOCKED", message: "Kontot är spärrat." });
        },
      },
    },
  },
  plugins: [nextCookies()],
});
