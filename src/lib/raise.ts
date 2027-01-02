import { formatRate, signedRate } from "./money";

// Egen fil, så att webbläsaren slipper hämta skattetabellerna som budget.ts behöver.

/**
 * Lönen skiljer sig från månaden innan. planned är den årliga höjningen, annars är en ny lön inlagd.
 * rate i hundradels procent, from och to är bruttolönen i hela kronor.
 */
export type Raise = { rate: number; from: number; to: number; planned: boolean };

/** "Höjs med 2 % i juli" eller "Ändrad lön i mars, +5 %" */
export const raiseText = (r: Raise, when = "den här månaden") => (r.planned ? `Höjs med ${formatRate(r.rate)} ${when}` : `Ändrad lön ${when}, ${signedRate(r.rate)}`);

/** Nettolönen är en vanlig rad i årsvyn och i den önskade budgeten. Det här är dess seriesId. */
export const netId = (userId: string) => `lon-${userId}`;
export const isNet = (r: { seriesId: string }) => r.seriesId.startsWith("lon-");
