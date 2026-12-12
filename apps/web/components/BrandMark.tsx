export function BrandMark({ tone = "ink" }: { tone?: "ink" | "paper" }) {
  const text = tone === "ink" ? "text-ink" : "text-paper";
  const tile = tone === "ink" ? "bg-ink" : "bg-gold";
  const stroke = tone === "ink" ? "#c6a15a" : "#14110e";
  return (
    <span className={`inline-flex items-center gap-2.5 ${text}`}>
      <svg viewBox="0 0 32 32" className={`h-8 w-8 rounded-lg ${tile}`} aria-hidden="true">
        <path d="M6 18.5 16 8.5 26 18.5" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M10.5 18.2h11v7.2h-11z" fill={stroke} />
      </svg>
      <span className="text-[1.15rem] font-semibold tracking-tight">luminasset</span>
    </span>
  );
}
