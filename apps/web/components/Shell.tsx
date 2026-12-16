import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { HelpButton } from "./ui";

export function Shell({
  map,
  onHelp,
  mapFirst = false,
  solo = false,
  children,
}: {
  map: ReactNode;
  onHelp: () => void;
  /** On a phone, show the aerial above the copy once the homeowner is pinning or reading a result. */
  mapFirst?: boolean;
  /** Full-width page, used for the printable summary. */
  solo?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#0b0b0c]">
      <header className="no-print flex items-center justify-between bg-[#0b0b0c] px-4 py-2 sm:px-6">
        <BrandMark />
        <HelpButton onClick={onHelp} />
      </header>
      <div
        className={
          solo
            ? "flex min-h-0 flex-1 flex-col bg-paper"
            : "flex min-h-0 flex-1 flex-col bg-ink lg:grid lg:h-[calc(100dvh-5.5rem)] lg:grid-cols-[minmax(440px,560px)_minmax(0,1fr)] lg:overflow-hidden"
        }
      >
        <main className={`${mapFirst ? "order-2" : "order-1"} bg-paper text-ink lg:order-1 lg:overflow-y-auto`}>
          <div className={`mx-auto w-full px-5 pb-16 pt-5 lg:px-8 lg:pb-16 lg:pt-8 ${solo ? "max-w-3xl" : "max-w-xl"}`}>
            {children}
          </div>
        </main>
        {solo ? null : (
          <aside className={`no-print relative ${mapFirst ? "order-1" : "order-2"} h-[38vh] min-h-[220px] lg:order-2 lg:h-auto`}>
            {map}
          </aside>
        )}
      </div>
    </div>
  );
}
