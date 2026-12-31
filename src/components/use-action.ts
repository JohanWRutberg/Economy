"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import type { Result } from "@/server/action";

type Options<T> = { done?: string; onOk?: (data: T) => void; onError?: (r: Extract<Result, { ok: false }>) => void };

/** Kör en serveråtgärd, visar fel och håller reda på om den pågår. */
export function useAction() {
  const [pending, start] = useTransition();
  const run = <T,>(action: () => Promise<Result<T>>, { done, onOk, onError }: Options<T> = {}) =>
    start(async () => {
      const r = await action().catch((): Result<T> => ({ ok: false, error: "Vi fick ingen kontakt med servern. Kontrollera uppkopplingen och försök igen." }));
      if (!r.ok) {
        onError?.(r);
        toast.error(r.error);
        return;
      }
      if (done) toast.success(done);
      onOk?.(r.data);
    });
  return [pending, run] as const;
}
