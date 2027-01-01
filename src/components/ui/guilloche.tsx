import { cn } from "@/lib/cn";

/**
 * Rosett av samma slag som det fina linjemönstret på en sedel. R är antalet blad.
 * Ritas som Bézierkurvor längs kurvans egen tangent, så att den är mjuk även förstorad.
 */
function rosette(R: number, r: number, d: number, turns: number) {
  const scale = 100 / (R - r + d);
  const k = (R - r) / r;
  const steps = R * 12;
  const dt = (Math.PI * 2 * turns) / steps;
  let path = "";
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const x = ((R - r) * Math.cos(t) + d * Math.cos(k * t)) * scale;
    const y = ((R - r) * Math.sin(t) - d * Math.sin(k * t)) * scale;
    // En tredjedel av tangenten ger kurvans kontrollpunkter; S speglar den förra åt oss.
    const cx = ((-(R - r) * Math.sin(t) - d * k * Math.sin(k * t)) * scale * dt) / 3;
    const cy = (((R - r) * Math.cos(t) - d * k * Math.cos(k * t)) * scale * dt) / 3;
    const end = `${(x - cx).toFixed(2)} ${(y - cy).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
    if (i === 0) path = `M${x.toFixed(2)} ${y.toFixed(2)}C${(x + cx).toFixed(2)} ${(y + cy).toFixed(2)} `;
    else path += i === 1 ? end : `S${end}`;
  }
  return `${path}Z`;
}
const OUTER = rosette(47, 18, 26, 18);
const INNER = rosette(31, 12, 15, 12);

/**
 * Rosetterna vrider sig långsamt åt var sitt håll. Med `draw` ritas linjerna först upp.
 * Varje rosett är en egen svg, så att webbläsaren kan rotera den utan att rita om linjerna.
 */
export function Guilloche({ className, draw = false }: { className?: string; draw?: boolean }) {
  const line = draw ? "guilloche-draw" : undefined;
  return (
    <div aria-hidden className={cn("pointer-events-none aspect-square", className)}>
      <svg viewBox="-102 -102 204 204" fill="none" className="guilloche-turn absolute inset-0 size-full">
        <path d={OUTER} pathLength={1} className={line} stroke="var(--note-line)" strokeWidth=".45" />
      </svg>
      <svg viewBox="-102 -102 204 204" fill="none" className="guilloche-turn-back absolute inset-[27%] size-[46%]">
        <path d={INNER} pathLength={1} className={line} stroke="var(--note-warm)" strokeWidth=".7" />
      </svg>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="9" fill="var(--note)" />
      <g className="origin-center transition-transform duration-700 ease-out group-hover:rotate-90" fill="none" stroke="var(--note-line)" strokeWidth="1.6">
        {[0, 45, 90, 135].map((a) => <ellipse key={a} cx="16" cy="16" rx="10" ry="4.2" transform={`rotate(${a} 16 16)`} />)}
      </g>
      <circle cx="16" cy="16" r="2.6" fill="var(--note-warm)" />
    </svg>
  );
}
