"use client";

import { displayedEpc, type EpcCertificate, type SiteChecks } from "@luminasset/estimator-core";

const BAND_CLASS: Record<string, string> = {
  A: "bg-[#008054] text-white",
  B: "bg-[#19b459] text-white",
  C: "bg-[#8dce46] text-ink",
  D: "bg-[#ffd500] text-ink",
  E: "bg-[#fcaa65] text-ink",
  F: "bg-[#ef8023] text-white",
  G: "bg-[#e9153b] text-white",
};

export function SiteChecksCard({
  checks,
  pending,
  selectedLmk,
  onSelectLmk,
}: {
  checks: SiteChecks | null;
  pending: boolean;
  selectedLmk: string | null;
  onSelectLmk: (lmkKey: string) => void;
}) {
  if (!checks && !pending) return null;

  return (
    <section className="mt-6 rounded-3xl border border-line bg-card p-4" data-testid="site-checks" aria-busy={pending}>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Site and property checks</p>
      <h2 className="mt-1 font-display text-2xl text-ink">Desktop checks for this home</h2>
      {pending && !checks ? <p className="mt-3 text-sm text-stone">Looking up the EPC, planning designations and flood zone.</p> : null}
      {checks ? <ChecksBody checks={checks} selectedLmk={selectedLmk} onSelectLmk={onSelectLmk} /> : null}
    </section>
  );
}

function ChecksBody({
  checks,
  selectedLmk,
  onSelectLmk,
}: {
  checks: SiteChecks;
  selectedLmk: string | null;
  onSelectLmk: (lmkKey: string) => void;
}) {
  const epc = displayedEpc(checks.epc, selectedLmk);
  return (
    <div className="mt-4 space-y-4">
      <EpcBlock epcStatus={checks.epc} certificate={epc} selectedLmk={selectedLmk} onSelectLmk={onSelectLmk} />
      <HeritageBlock heritage={checks.heritage} />
      <FloodBlock flood={checks.flood} />
      <p className="text-xs leading-relaxed text-stone">{checks.attribution}</p>
    </div>
  );
}

function EpcBlock({
  epcStatus,
  certificate,
  selectedLmk,
  onSelectLmk,
}: {
  epcStatus: SiteChecks["epc"];
  certificate: EpcCertificate | null;
  selectedLmk: string | null;
  onSelectLmk: (lmkKey: string) => void;
}) {
  return (
    <div>
      <h3 className="font-semibold">Energy performance certificate</h3>
      {epcStatus.addresses.length > 1 ? (
        <label className="no-print mt-2 block text-sm">
          EPC address
          <select
            className="mt-1 h-10 w-full rounded-2xl border border-line bg-paper px-3"
            data-testid="epc-address"
            value={selectedLmk ?? certificate?.lmkKey ?? ""}
            onChange={(event) => onSelectLmk(event.target.value)}
          >
            <option value="">Choose the address</option>
            {epcStatus.addresses.map((item) => (
              <option key={item.lmkKey ?? item.address} value={item.lmkKey ?? ""}>
                {item.address}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {epcStatus.status === "unconfigured" ? (
        <p className="mt-2 text-sm text-stone">An energy performance certificate will appear here once the register is connected.</p>
      ) : epcStatus.status !== "ok" ? (
        <p className="mt-2 text-sm text-stone">{epcStatus.note}</p>
      ) : null}
      {certificate ? <EpcDetail certificate={certificate} /> : epcStatus.status === "ok" ? <p className="mt-2 text-sm text-stone">{epcStatus.note}</p> : null}
    </div>
  );
}

function EpcDetail({ certificate }: { certificate: EpcCertificate }) {
  return (
    <div className="mt-2 text-sm" data-testid="epc-detail">
      <div className="flex flex-wrap items-center gap-2">
        <Band letter={certificate.currentEnergyRating} label="Current" />
        <span className="text-stone">to</span>
        <Band letter={certificate.potentialEnergyRating} label="Potential" />
        {certificate.currentEnergyEfficiency !== null ? (
          <span className="text-stone">SAP {certificate.currentEnergyEfficiency} to {certificate.potentialEnergyEfficiency ?? "n/a"}</span>
        ) : null}
      </div>
      <p className="mt-2 font-medium">{certificate.address}</p>
      <p className="text-stone">
        {[certificate.propertyType, certificate.builtForm, certificate.totalFloorAreaSqm !== null ? `${certificate.totalFloorAreaSqm} m²` : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {certificate.roofDescription ? <p className="mt-1">Roof: {certificate.roofDescription}</p> : null}
      {certificate.mainheatDescription ? <p>Heating: {certificate.mainheatDescription}</p> : null}
      <p>{certificate.solarPvRecorded ? "Solar PV is already recorded on this EPC." : "No solar PV is recorded on this EPC."}</p>
      {certificate.lodgementDate ? <p className="text-stone">Lodged {certificate.lodgementDate}</p> : null}
    </div>
  );
}

function Band({ letter, label }: { letter: string | null; label: string }) {
  const tone = letter ? BAND_CLASS[letter] ?? "bg-paper text-ink" : "bg-paper text-stone";
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold ${tone}`} data-testid={label === "Current" ? "epc-rating" : undefined}>
      <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      {letter ?? "n/a"}
    </span>
  );
}

function HeritageBlock({ heritage }: { heritage: SiteChecks["heritage"] }) {
  return (
    <div>
      <h3 className="font-semibold">Heritage and planning</h3>
      <ul className="mt-2 space-y-1 text-sm">
        <li>Conservation area: {flag(heritage.inConservationArea, heritage.conservationAreaNames)}</li>
        <li>Listed building: {flag(heritage.isListedOrNearListed, heritage.listedBuildingNames)}</li>
        <li>National park: {heritage.inNationalPark ? "Yes" : "No"}</li>
        <li>Area of Outstanding Natural Beauty: {heritage.inAonb ? "Yes" : "No"}</li>
        <li>Article 4 direction: {heritage.hasArticle4 ? "Yes" : "No"}</li>
      </ul>
      <p className="mt-2 text-sm text-stone" data-testid="heritage-note">
        {heritage.planningNote}
      </p>
    </div>
  );
}

function FloodBlock({ flood }: { flood: SiteChecks["flood"] }) {
  return (
    <div>
      <h3 className="font-semibold">Flood risk</h3>
      <p className="mt-2 text-sm font-semibold" data-testid="flood-zone">
        {flood.floodZone}
      </p>
      {flood.nearbyFloodAreas.count > 0 ? (
        <p className="mt-1 text-sm text-stone">
          {flood.nearbyFloodAreas.count} flood area{flood.nearbyFloodAreas.count === 1 ? "" : "s"} within 0.5 km: {flood.nearbyFloodAreas.names.join("; ")}
        </p>
      ) : null}
      <p className="mt-1 text-sm text-stone" data-testid="flood-note">
        {flood.floodNote}
      </p>
    </div>
  );
}

function flag(active: boolean, names: string[]): string {
  if (!active) return "No";
  return names.length > 0 ? `Yes. ${names.join("; ")}` : "Yes";
}
