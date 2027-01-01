import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Status } from "@/lib/ashore/decide";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "clay" | "quiet" }) {
  const look = {
    primary: "bg-brass text-brass-ink hover:opacity-90",
    ghost: "border border-line bg-surface text-fg hover:bg-surface-2",
    clay: "bg-clay text-paper hover:opacity-90",
    quiet: "text-muted hover:text-fg",
  }[variant];
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50",
        look,
        className,
      )}
      {...props}
    />
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-lg border border-line bg-surface p-4 sm:p-5", className)}>{children}</section>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

export const fieldClass =
  "min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base text-fg outline-none";

export function StatusPill({ status }: { status: Status }) {
  const look = {
    yes: "bg-brass text-brass-ink",
    partial: "border border-brass text-brass",
    no: "bg-clay text-paper",
    unknown: "border border-line text-muted",
  }[status];
  const label = { yes: "Yes", partial: "Partial", no: "No", unknown: "Unknown" }[status];
  return <span className={cn("inline-flex min-h-8 items-center rounded-full px-3 text-xs font-medium", look)}>{label}</span>;
}
