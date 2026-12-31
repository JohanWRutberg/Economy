import { execFileSync } from "node:child_process";
import pg from "pg";
import { TEST_DB } from "../playwright.config";

/** Skapar testdatabasen vid behov och tömmer den. Rör aldrig den vanliga databasen. */
export default async function setup() {
  const admin = new pg.Client(TEST_DB.replace(/economy_test$/, "economy"));
  await admin.connect();
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'economy_test'");
  if (!rowCount) await admin.query("CREATE DATABASE economy_test");
  await admin.end();
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: TEST_DB, DATABASE_URL_UNPOOLED: "" }, stdio: "pipe" });
  const db = new pg.Client(TEST_DB);
  await db.connect();
  await db.query('TRUNCATE "User", "Verification", "RateLimit" CASCADE');
  await db.end();
}
