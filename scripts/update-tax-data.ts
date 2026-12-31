/**
 * Hämtar kommunala skattesatser och skattetabeller från Skatteverkets öppna data
 * och sparar dem komprimerat i src/data/tax/<år>.json.
 *
 *   npm run tax:update -- 2028
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://skatteverket.entryscape.net/rowstore/dataset";
const RATES = `${BASE}/c67b320b-ffee-4876-b073-dd9236cd2a99`;
const TABLES = `${BASE}/88320397-5c32-4c16-ae79-d36d95b17b95`;
const PAGE = 500;

type Row = Record<string, string>;

async function fetchPage(url: string, year: number, offset: number) {
  const query = `${encodeURIComponent("år")}=${year}&_limit=${PAGE}&_offset=${offset}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${url}?${query}`, { signal: AbortSignal.timeout(30_000) }).catch((e: unknown) => e as Error);
    if (res instanceof Response && res.ok) return (await res.json()) as { resultCount: number; results: Row[] };
    if (attempt === 4) throw new Error(`Kunde inte hämta ${url} (${res instanceof Response ? res.status : res.message})`);
    await new Promise((r) => setTimeout(r, attempt * 800));
  }
}

async function fetchAll(url: string, year: number) {
  const first = await fetchPage(url, year, 0);
  const offsets: number[] = [];
  for (let o = PAGE; o < first.resultCount; o += PAGE) offsets.push(o);
  const rows = [...first.results];
  // Högst fyra samtidiga anrop, för att vara snäll mot Skatteverkets tjänst.
  while (offsets.length) {
    const pages = await Promise.all(offsets.splice(0, 4).map((o) => fetchPage(url, year, o)));
    for (const p of pages) rows.push(...p.results);
  }
  if (rows.length !== first.resultCount) throw new Error(`Fick ${rows.length} av ${first.resultCount} rader för ${year}`);
  return rows;
}

const LOWER = new Set(["och", "i", "församling", "pastorat", "församlingar", "med", "vid", "domkyrkoförsamling", "kyrkliga", "samfällighet"]);
function prettify(raw: string) {
  const words = raw.trim().replace(/\s+/g, " ").toLocaleLowerCase("sv").split(" ");
  return words
    .map((w, i) => (i > 0 && LOWER.has(w) ? w : w.replace(/(^|[-/(])(\p{L})/gu, (_, p: string, c: string) => p + c.toLocaleUpperCase("sv"))))
    .join(" ");
}

async function build(year: number) {
  const [rates, tables] = await Promise.all([fetchAll(RATES, year), fetchAll(TABLES, year)]);
  if (!rates.length || !tables.length) throw new Error(`Skatteverket har inte publicerat ${year} än.`);

  const municipalities = new Map<string, { code: string; name: string; municipal: number; region: number; parishes: [string, number, number][] }>();
  for (const r of rates) {
    const code = r["församlings-kod"].replace(/\s/g, "").slice(0, 4);
    const m = municipalities.get(code) ?? {
      code,
      name: prettify(r["kommun"]),
      municipal: Number(r["kommunal-skatt"]),
      region: Number(r["landstings-skatt"]),
      parishes: [],
    };
    // [namn, kyrkoavgift, begravningsavgift]
    m.parishes.push([prettify(r["församling"]), Number(r["kyrkoavgift"]), Number(r["begravnings-avgift"])]);
    municipalities.set(code, m);
  }
  const list = [...municipalities.values()].sort((a, b) => a.name.localeCompare(b.name, "sv"));
  for (const m of list) m.parishes.sort((a, b) => a[0].localeCompare(b[0], "sv"));

  // [från, till, kolumn 1 (under 66 år), kolumn 3 (66 år och äldre)]
  const out: Record<string, { amounts: number[][]; percents: number[][] }> = {};
  for (const r of tables) {
    const kind = r["antal dgr"] === "30B" ? "amounts" : r["antal dgr"] === "30%" ? "percents" : null;
    if (!kind) continue;
    const t = (out[r["tabellnr"]] ??= { amounts: [], percents: [] });
    t[kind].push([Number(r["inkomst fr.o.m."]), Number(r["inkomst t.o.m."] || 0), Number(r["kolumn 1"] || 0), Number(r["kolumn 3"] || 0)]);
  }
  for (const t of Object.values(out)) for (const l of [t.amounts, t.percents]) l.sort((a, b) => a[0] - b[0]);

  const bad = JSON.stringify([list, out]).includes("null");
  if (bad) throw new Error(`Ogiltiga tal i datat för ${year}`);

  const dir = path.join(process.cwd(), "src/data/tax");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${year}.json`), JSON.stringify({ year, municipalities: list, tables: out }));
  console.log(`${year}: ${list.length} kommuner, ${rates.length} församlingar, ${Object.keys(out).length} skattetabeller`);
}

/** Skriver om src/data/tax/index.ts så att alla nedladdade år följer med. */
async function writeIndex() {
  const dir = path.join(process.cwd(), "src/data/tax");
  const found = (await readdir(dir)).filter((f) => /^\d{4}\.json$/.test(f)).map((f) => f.slice(0, 4)).sort();
  const lines = [
    "// Genererad av scripts/update-tax-data.ts. Ändra inte för hand.",
    'import type { TaxYear } from "@/lib/tax-types";',
    ...found.map((y) => `import y${y} from "./${y}.json";`),
    "",
    `export const TAX_YEARS = [${found.map((y) => `y${y}`).join(", ")}] as unknown as TaxYear[];`,
    "",
  ];
  await writeFile(path.join(dir, "index.ts"), lines.join("\n"));
}

const years = process.argv.slice(2).map(Number).filter((y) => Number.isInteger(y) && y > 2000);
if (!years.length) {
  console.error("Ange minst ett år, till exempel: npm run tax:update -- 2028");
  process.exit(1);
}
Promise.all(years.map(build)).then(writeIndex).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
