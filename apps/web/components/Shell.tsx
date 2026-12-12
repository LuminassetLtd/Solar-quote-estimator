import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { HelpButton } from "./ui";

export function Shell({
  map,
  onHelp,
  mapFirst = false,
  children,
}: {
  map: ReactNode;
  onHelp: () => void;
  /** On a phone, show the aerial above the copy once the homeowner is pinning or reading a result. */
  mapFirst?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-ink lg:grid lg:h-dvh lg:grid-cols-[minmax(440px,560px)_minmax(0,1fr)] lg:overflow-hidden">
      <div className="order-1 flex items-center justify-between bg-paper px-5 py-4 text-ink lg:hidden">
        <BrandMark />
        <HelpButton onClick={onHelp} />
      </div>
      <main className={`${mapFirst ? "order-3" : "order-2"} bg-paper text-ink lg:order-1 lg:overflow-y-auto`}>
        <div className="mx-auto hidden max-w-xl items-center px-8 pt-7 lg:flex">
          <BrandMark />
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-16 pt-4 lg:px-8 lg:pb-16 lg:pt-8">{children}</div>
      </main>
      <aside className={`relative ${mapFirst ? "order-2" : "order-3"} h-[38vh] min-h-[220px] lg:order-2 lg:h-dvh`}>
        {map}
        <div className="absolute right-4 top-4 z-20 hidden lg:block">
          <HelpButton onClick={onHelp} />
        </div>
      </aside>
    </div>
  );
}
