"use client";
import { useId } from "react";
import { cn } from "@/lib/cn";

type FieldProps = { label: string; hint?: React.ReactNode; error?: string; className?: string };

export function Field({ label, hint, error, className, children }: FieldProps & { children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}-note`} className={cn("text-sm", error ? "text-neg" : "text-muted")}>{note}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className, ...input }: FieldProps & React.ComponentProps<"input">) {
  return <Field {...{ label, hint, error, className }}>{(p) => <input className="input" {...p} {...input} />}</Field>;
}

export function SelectField({ label, hint, error, className, children, ...select }: FieldProps & React.ComponentProps<"select">) {
  return <Field {...{ label, hint, error, className }}>{(p) => <select className="input" {...p} {...select}>{children}</select>}</Field>;
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <label htmlFor={id} className="font-medium">{label}</label>
        {hint && <p id={`${id}-h`} className="text-sm text-muted">{hint}</p>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-h` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full border transition disabled:opacity-55", checked ? "border-brand bg-brand" : "bg-line")}>
        <span className={cn("absolute top-1/2 left-0.5 size-5 -translate-y-1/2 rounded-full transition-transform", checked ? "translate-x-5 bg-on-brand" : "bg-surface")} />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({ legend, value, onChange, options }: { legend: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const group = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border bg-sunken p-1">
        {options.map((o) => (
          <label key={o.value} className="grid min-h-10 cursor-pointer place-items-center rounded-lg px-2 text-center text-sm font-medium text-muted has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
            <input type="radio" name={group} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
