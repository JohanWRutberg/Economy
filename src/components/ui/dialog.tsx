"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { IconButton } from "./button";

/**
 * Innehållet monteras först när dialogen öppnas, så formulär börjar alltid om från början.
 * Klick utanför stänger därför inte: ett felklick skulle kasta allt man fyllt i.
 */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    if (!d.open) d.showModal();
    return () => d.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[92dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-3xl bg-surface p-0 shadow-2xl">
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={id} className="pt-1.5 text-2xl">{title}</h2>
          <IconButton label="Stäng" onClick={onClose} className="-mt-1 -mr-2"><X /></IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
