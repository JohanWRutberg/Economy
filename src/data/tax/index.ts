// Genererad av scripts/update-tax-data.ts. Ändra inte för hand.
import type { TaxYear } from "@/lib/tax-types";
import y2025 from "./2025.json";
import y2026 from "./2026.json";
import y2027 from "./2027.json";

export const TAX_YEARS = [y2025, y2026, y2027] as unknown as TaxYear[];
