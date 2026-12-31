import "server-only";
import nodemailer from "nodemailer";
import { env } from "./env";

const transport = nodemailer.createTransport(env.SMTP_URL);
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Mail = { to: string; name: string; subject: string; text: string; button: string; url: string };

export async function sendMail({ to, name, subject, text, button, url }: Mail) {
  // Länken loggar in den som har den, så den får aldrig hamna i produktionens loggar.
  if (process.env.NODE_ENV === "development") console.log(`\n✉  ${subject}\n   ${url}\n`);
  await transport.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    text: `Hej ${name}!\n\n${text}\n\n${button}: ${url}\n\nOm du inte bad om det här kan du bortse från mejlet.`,
    html: `<!doctype html><html lang="sv"><body style="margin:0;background:#e9eeec;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#13262b">
<table role="presentation" width="100%"><tr><td align="center"><table role="presentation" width="480" style="max-width:480px;background:#fbfcfb;border-radius:16px;padding:32px">
<tr><td><p style="margin:0 0 24px;font-weight:700;font-size:18px;color:#0e5a63">Economy</p>
<h1 style="margin:0 0 16px;font-size:22px">${escape(subject)}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.55">Hej ${escape(name)}! ${escape(text)}</p>
<a href="${escape(url)}" style="display:inline-block;background:#0e5a63;color:#fff;text-decoration:none;font-weight:600;padding:13px 22px;border-radius:999px">${escape(button)}</a>
<p style="margin:28px 0 0;font-size:13px;line-height:1.5;color:#566a6e">Om du inte bad om det här kan du bortse från mejlet.</p></td></tr></table></td></tr></table></body></html>`,
  });
}
