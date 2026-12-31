/** Rosett av samma slag som det fina linjemönstret på en sedel. */
function rosette(R: number, r: number, d: number, turns: number, steps: number) {
  const scale = 100 / (R - r + d);
  let path = "";
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2 * turns;
    const x = ((R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t)) * scale;
    const y = ((R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t)) * scale;
    path += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${path}Z`;
}
const OUTER = rosette(47, 18, 26, 18, 900);
const INNER = rosette(31, 12, 15, 12, 520);

export function Guilloche({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="-102 -102 204 204" fill="none" className={className}>
      <path d={OUTER} stroke="var(--note-line)" strokeWidth=".45" />
      <path d={INNER} stroke="var(--note-warm)" strokeWidth=".7" transform="scale(.46)" />
    </svg>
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
