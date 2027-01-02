"use client";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "../ui/button";

/** Ihopfälld från början. Det som bara ska synas utfällt får klassen group-data-[open=false]/fold:hidden, så att även rader mitt i en tabell går att fälla in. */
export function Fold({ more, less, children }: { more: string; less: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div data-open={open} className="group/fold">
      <div id={id}>{children}</div>
      <Button variant="soft" className="mt-3 min-h-10 px-4" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><ChevronDown className={cn(open && "rotate-180")} />{open ? less : more}</Button>
    </div>
  );
}
