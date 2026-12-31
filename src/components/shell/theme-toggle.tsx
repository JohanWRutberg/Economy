"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/** Ett mynt som vänds: solen på ena sidan, månen på den andra. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const face = "absolute inset-0 grid place-items-center rounded-full border-2 backface-hidden [&_svg]:size-[1.1rem]";
  return (
    <button type="button" aria-label="Växla mellan ljust och mörkt läge" title="Växla mellan ljust och mörkt läge"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="grid size-11 shrink-0 place-items-center rounded-full perspective-distant">
      <span className="relative size-9 transition-transform duration-500 ease-out transform-3d dark:rotate-y-180">
        <span className={`${face} border-[#d9a441] bg-[#f6dc9a] text-[#6b4a08]`}><Sun /></span>
        <span className={`${face} rotate-y-180 border-[#8fa6ab] bg-[#24454b] text-[#dcebe8]`}><Moon /></span>
      </span>
    </button>
  );
}
