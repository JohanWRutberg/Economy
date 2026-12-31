import { cn } from "@/lib/cn";

export function RoleBadge({ role, className }: { role: "USER" | "ADMIN"; className?: string }) {
  const admin = role === "ADMIN";
  return <span className={cn("shrink-0 rounded-full px-3 py-1 text-sm font-semibold", admin ? "bg-brand text-on-brand" : "bg-sunken", className)}>{admin ? "Admin" : "User"}</span>;
}
