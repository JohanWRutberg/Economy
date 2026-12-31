import { cn } from "@/lib/cn";

const variants = {
  primary: "bg-brand text-on-brand hover:opacity-90",
  soft: "bg-sunken text-ink border hover:border-brand",
  ghost: "text-ink hover:bg-sunken",
  danger: "text-neg border border-neg/40 hover:bg-neg/10",
  note: "bg-note-ink text-note hover:opacity-90",
};
export function buttonClass(variant: keyof typeof variants = "primary", className?: string) {
  return cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.95rem] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-55 [&_svg]:size-[1.1rem] [&_svg]:shrink-0", variants[variant], className);
}
export function Button({ variant, className, type = "button", ...props }: React.ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
export function IconButton({ label, className, ...props }: React.ComponentProps<"button"> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={cn("grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-sunken hover:text-ink disabled:opacity-45 [&_svg]:size-5", className)} {...props} />;
}
