import "server-only";
import { db } from "./db";

/** "Åsa Öberg" → "asaoberg", med en siffra på slutet om det är upptaget. */
export async function freeUsername(name: string) {
  const base = name.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 20).padEnd(3, "0");
  const taken = new Set((await db.user.findMany({ where: { username: { startsWith: base } }, select: { username: true } })).map((u) => u.username));
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) candidate = `${base}${n}`;
  return candidate;
}
