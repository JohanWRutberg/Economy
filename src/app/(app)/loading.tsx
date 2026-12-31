export default function Loading() {
  return (
    <div role="status" aria-label="Laddar" className="grid animate-pulse gap-5">
      <div className="h-10 w-56 rounded-xl bg-surface" />
      <div className="h-64 rounded-3xl bg-surface" />
      <div className="grid gap-5 lg:grid-cols-2"><div className="h-72 rounded-3xl bg-surface" /><div className="h-72 rounded-3xl bg-surface" /></div>
    </div>
  );
}
