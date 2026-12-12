import type { ButtonHTMLAttributes, ReactNode } from "react";

export function GoldButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-full bg-gold px-6 text-base font-semibold text-ink transition hover:bg-gold-bright disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`inline-flex h-12 items-center justify-center rounded-full border border-line bg-card px-5 text-base font-semibold text-ink transition hover:border-gold disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function IconButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-lg text-ink transition hover:border-gold disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center rounded-full bg-gold px-4 text-sm font-semibold text-ink shadow-card"
    >
      Help
    </button>
  );
}

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-stone">
      {children}
    </span>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export const inputClass =
  "h-12 w-full rounded-2xl border border-line bg-card px-4 text-base text-ink outline-none ring-gold placeholder:text-stone/70 focus:ring-2";
