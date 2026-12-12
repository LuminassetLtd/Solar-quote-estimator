import { GoldButton, IconButton } from "../ui";

export function PinStep({
  label,
  error,
  onBack,
  onConfirm,
  onReset,
}: {
  label: string;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
  onReset: () => void;
}) {
  return (
    <div className="rise">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Pin your roof</p>
      <h1 className="mt-3 font-display text-4xl leading-tight text-ink">Put the crosshair on the roof</h1>
      <p className="mt-3 text-stone">
        Drag the aerial photo so the gold crosshair sits in the middle of {label}. This confirms the building before we read the slopes.
      </p>
      {error ? (
        <p className="mt-4 text-sm text-gold-deep" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex items-center gap-3">
        <IconButton type="button" aria-label="Back to address" onClick={onBack}>
          ←
        </IconButton>
        <GoldButton type="button" data-testid="confirm-roof" className="flex-1" onClick={onConfirm}>
          This is my roof
        </GoldButton>
      </div>
      <button type="button" className="mt-4 text-sm font-semibold text-gold-deep underline-offset-4 hover:underline" onClick={onReset}>
        Reset the pin to the address
      </button>
    </div>
  );
}
