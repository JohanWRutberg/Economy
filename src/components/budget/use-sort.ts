"use client";
import { useSyncExternalStore } from "react";
import { isSort, type Sort } from "@/lib/sort";

const KEY = "sortering";
const listeners = new Set<() => void>();
// Gäller även om webbläsaren inte låter oss spara.
let chosen: Sort | null = null;

function read(): Sort {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(KEY);
    if (isSort(saved)) return saved;
  } catch {}
  return "day";
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function choose(sort: Sort) {
  chosen = sort;
  try { localStorage.setItem(KEY, sort); } catch {}
  listeners.forEach((l) => l());
}

/** Hur utgifterna sorteras. Valet sparas i webbläsaren och gäller alla månader. */
export const useSort = () => [useSyncExternalStore(subscribe, read, (): Sort => "day"), choose] as const;
