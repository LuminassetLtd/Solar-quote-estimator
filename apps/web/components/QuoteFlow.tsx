"use client";

import {
  createQuote,
  lifestyleAnnualUsage,
  verifiedUsageLabel,
  type AddressRecord,
  type CompassOrientation,
  type Quote,
  type SiteChecks,
  type SolarInsightsEnvelope,
} from "@luminasset/estimator-core";
import { useEffect, useMemo, useRef, useState } from "react";
import { RoofDiagram } from "./RoofDiagram";
import { RoofMap } from "./RoofMap";
import { HelpDialog } from "./HelpDialog";
import { Shell } from "./Shell";
import { AnalysingStep } from "./steps/AnalysingStep";
import { EstimateStep } from "./steps/EstimateStep";
import { QuoteCheckForm, SaveCard, SurveyForm, Thanks } from "./steps/Forms";
import { PinStep } from "./steps/PinStep";
import { RoofStep } from "./steps/RoofStep";
import { StartStep } from "./steps/StartStep";
import { SummarySheet } from "./steps/SummarySheet";
import { SiteChecksCard } from "./SiteChecksCard";

type Step = "start" | "pin" | "analysing" | "roof" | "estimate" | "summary" | "survey" | "check" | "thanks";

const HERO_PIN = { latitude: 51.43598, longitude: 0.02155 };

interface AddressSearchResponse {
  addresses?: AddressRecord[];
  normalisedPostcode?: string | null;
  error?: { message?: string };
}

export function QuoteFlow() {
  const [step, setStep] = useState<Step>("start");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [address, setAddress] = useState<AddressRecord | null>(null);
  const [pin, setPin] = useState(HERO_PIN);
  const [envelope, setEnvelope] = useState<SolarInsightsEnvelope | null>(null);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [baseUsageKwh, setBaseUsageKwh] = useState(3700);
  const [evCharger, setEvCharger] = useState(false);
  const [heatPump, setHeatPump] = useState(false);
  const [workFromHome, setWorkFromHome] = useState(false);
  const [disabledSlopes, setDisabledSlopes] = useState<CompassOrientation[]>([]);
  const [verifiedLabel, setVerifiedLabel] = useState<string | null>(null);
  const [panelCount, setPanelCount] = useState<number | null>(null);
  const [includeBattery, setIncludeBattery] = useState(true);
  const [batteryOnly, setBatteryOnly] = useState(false);
  const [bedrooms, setBedrooms] = useState(3);
  const [batteryKwh, setBatteryKwh] = useState<number | null>(null);
  const [smartOffPeak, setSmartOffPeak] = useState(false);
  const [showUnused, setShowUnused] = useState(false);
  const [saveDismissed, setSaveDismissed] = useState(false);
  const [saveForced, setSaveForced] = useState(false);
  const [saveReady, setSaveReady] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [thanksKind, setThanksKind] = useState<"site-survey" | "quote-check">("site-survey");
  const [siteChecks, setSiteChecks] = useState<SiteChecks | null>(null);
  const [siteChecksPending, setSiteChecksPending] = useState(false);
  const [epcLmk, setEpcLmk] = useState<string | null>(null);
  const siteRequest = useRef(0);

  const usageKwh = lifestyleAnnualUsage(baseUsageKwh, { evCharger, heatPump });

  const quote = useMemo<Quote | null>(() => {
    if (!envelope && !batteryOnly) return null;
    try {
      return createQuote({
        insights: envelope?.insights,
        annualUsageKwh: usageKwh,
        ...(panelCount !== null ? { panelCount } : {}),
        includeBattery: batteryOnly || includeBattery,
        batteryOnly,
        ...(batteryOnly ? { bedrooms } : {}),
        ...(batteryKwh !== null ? { batteryKwh } : {}),
        smartOffPeak,
        workFromHome,
        ...(disabledSlopes.length > 0 ? { disabledOrientations: disabledSlopes } : {}),
      });
    } catch {
      return null;
    }
  }, [batteryKwh, batteryOnly, bedrooms, disabledSlopes, envelope, includeBattery, panelCount, smartOffPeak, usageKwh, workFromHome]);

  useEffect(() => {
    if (step !== "estimate") {
      setSaveReady(false);
      return;
    }
    const id = window.setTimeout(() => setSaveReady(true), 1400);
    return () => window.clearTimeout(id);
  }, [step]);

  useEffect(() => {
    if (!helpOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setHelpOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpOpen]);

  async function search(query: string) {
    setSearching(true);
    setSearchError(null);
    try {
      const response = await fetch("/api/addresses/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const json = (await response.json()) as AddressSearchResponse;
      const found = json.addresses ?? [];
      setAddresses(found);
      if (!response.ok) {
        setSearchError(json.error?.message ?? "Address search didn't respond. Please try again.");
      } else if (found.length === 0) {
        setSearchError(
          json.normalisedPostcode
            ? `We don't have ${json.normalisedPostcode} in the demo set. Try SE12 0QA, ME14 4HH or ME14 5DY.`
            : "Enter a UK postcode, for example SE12 0QA.",
        );
      }
      if (json.normalisedPostcode) {
        void loadSiteChecks({ postcode: json.normalisedPostcode });
      }
    } catch {
      setSearchError("Address search didn't respond. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function choose(next: AddressRecord) {
    setAddress(next);
    setPin({ latitude: next.latitude, longitude: next.longitude });
    setEnvelope(null);
    setInsightsError(null);
    setBaseUsageKwh(next.suggestedAnnualUsageKwh);
    setEvCharger(false);
    setHeatPump(false);
    setWorkFromHome(false);
    setDisabledSlopes([]);
    setVerifiedLabel(null);
    setBedrooms(next.bedrooms);
    setPanelCount(null);
    setBatteryKwh(null);
    setBatteryOnly(false);
    setIncludeBattery(true);
    setShowUnused(false);
    setStep("pin");
    void loadSiteChecks({
      postcode: next.postcode,
      address: next.label,
      latitude: next.latitude,
      longitude: next.longitude,
    });
  }

  async function loadSiteChecks(params: {
    postcode: string;
    address?: string;
    latitude?: number;
    longitude?: number;
    certificateNumber?: string;
  }) {
    const requestId = siteRequest.current + 1;
    siteRequest.current = requestId;
    setSiteChecksPending(true);
    const query = new URLSearchParams({ postcode: params.postcode });
    if (params.address) query.set("address", params.address);
    if (params.certificateNumber) query.set("certificate", params.certificateNumber);
    if (typeof params.latitude === "number") query.set("lat", String(params.latitude));
    if (typeof params.longitude === "number") query.set("lng", String(params.longitude));
    try {
      const response = await fetch(`/api/site-checks?${query.toString()}`);
      const json = (await response.json()) as SiteChecks;
      if (requestId !== siteRequest.current) return;
      if (!response.ok || !json.epc || !json.heritage || !json.flood) return;
      setSiteChecks(json);
      setEpcLmk(json.epc.match?.lmkKey ?? null);
    } catch {
      if (requestId === siteRequest.current) setSiteChecks(null);
    } finally {
      if (requestId === siteRequest.current) setSiteChecksPending(false);
    }
  }

  async function confirmRoof() {
    if (!address) return;
    setStep("analysing");
    setInsightsError(null);
    const started = performance.now();
    try {
      const response = await fetch("/api/solar/insights", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          latitude: pin.latitude,
          longitude: pin.longitude,
          propertyId: address.id,
        }),
      });
      const json = (await response.json()) as SolarInsightsEnvelope & { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(json.error?.message ?? "We couldn't read this roof.");
      }
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const wait = Math.max(0, (reduced ? 350 : 2400) - (performance.now() - started));
      await new Promise((resolve) => window.setTimeout(resolve, wait));
      setEnvelope(json);
      setStep("roof");
    } catch (error) {
      setInsightsError(error instanceof Error ? error.message : "We couldn't read this roof.");
      setStep("pin");
    }
  }

  function restart() {
    setStep("start");
    setAddresses([]);
    setAddress(null);
    setPin(HERO_PIN);
    setEnvelope(null);
    setBatteryOnly(false);
    setBaseUsageKwh(3700);
    setEvCharger(false);
    setHeatPump(false);
    setWorkFromHome(false);
    setDisabledSlopes([]);
    setVerifiedLabel(null);
    setPanelCount(null);
    setBatteryKwh(null);
    setSaveDismissed(false);
    setSaveForced(false);
    setSiteChecks(null);
    setSiteChecksPending(false);
    setEpcLmk(null);
    siteRequest.current += 1;
  }

  const siteChecksCard = (
    <SiteChecksCard
      checks={siteChecks}
      pending={siteChecksPending}
      selectedLmk={epcLmk}
      onSelectLmk={(lmk) => {
        setEpcLmk(lmk || null);
        if (!address || !lmk) return;
        void loadSiteChecks({
          postcode: address.postcode,
          address: address.label,
          latitude: address.latitude,
          longitude: address.longitude,
          certificateNumber: lmk,
        });
      }}
    />
  );

  const showSave = step === "estimate" && (saveForced || (saveReady && !saveDismissed));
  const mapCenter = step === "start" ? HERO_PIN : pin;
  const interactive = step === "pin";
  const panels = step === "roof" || step === "estimate" ? (batteryOnly ? [] : (quote?.roof?.panels ?? [])) : [];

  return (
    <>
      <Shell
        onHelp={() => setHelpOpen(true)}
        mapFirst={step !== "start" && step !== "summary"}
        solo={step === "summary"}
        map={
          <RoofMap
            center={mapCenter}
            interactive={interactive}
            onCenterChange={setPin}
            panels={panels}
            showCrosshair={step === "start" || step === "pin" || step === "analysing"}
            caption={
              step === "pin"
                ? "Drag the map. Keep the crosshair on the roof."
                : step === "start"
                  ? "Next, you'll pin your own roof."
                  : undefined
            }
            overlay={
              quote?.roof && (step === "roof" || (step === "estimate" && !batteryOnly)) ? (
                <div
                  className="absolute bottom-16 left-3 z-10 h-36 w-36 overflow-hidden rounded-2xl border border-gold/40 bg-[#0b0b0c] shadow-card sm:h-44 sm:w-44"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <RoofDiagram
                    analysis={quote.roof}
                    onToggle={(orientation) => {
                      setDisabledSlopes((current) =>
                        current.includes(orientation)
                          ? current.filter((item) => item !== orientation)
                          : [...current, orientation],
                      );
                      setPanelCount(null);
                    }}
                  />
                </div>
              ) : null
            }
          />
        }
      >
        {step === "start" ? (
          <StartStep
            searching={searching}
            error={searchError}
            addresses={addresses}
            onSearch={search}
            onChoose={choose}
          />
        ) : null}
        {step === "pin" && address ? (
          <PinStep
            label={address.label}
            error={insightsError}
            onBack={() => setStep("start")}
            onConfirm={confirmRoof}
            onReset={() => setPin({ latitude: address.latitude, longitude: address.longitude })}
          />
        ) : null}
        {step === "analysing" ? <AnalysingStep /> : null}
        {step === "roof" && quote ? (
          <RoofStep
            quote={quote}
            showUnused={showUnused}
            sourceNote={envelope?.note ?? ""}
            bedrooms={bedrooms}
            onToggleUnused={() => setShowUnused((value) => !value)}
            onUsage={(next) => {
              setBaseUsageKwh(next);
              setPanelCount(null);
              setVerifiedLabel((current) => (current ? null : current));
            }}
            postcode={address?.postcode ?? null}
            addressLabel={address?.label ?? null}
            verifiedLabel={verifiedLabel}
            onVerifiedUsage={(kwhValue, maskedMpan) => {
              setBaseUsageKwh(kwhValue);
              setPanelCount(null);
              setVerifiedLabel(verifiedUsageLabel(maskedMpan));
            }}
            baseUsageKwh={baseUsageKwh}
            evCharger={evCharger}
            heatPump={heatPump}
            workFromHome={workFromHome}
            onEvCharger={() => {
              setEvCharger((value) => !value);
              setPanelCount(null);
            }}
            onHeatPump={() => {
              setHeatPump((value) => !value);
              setPanelCount(null);
            }}
            onWorkFromHome={() => setWorkFromHome((value) => !value)}
            onToggleSlope={(orientation) => {
              setDisabledSlopes((current) =>
                current.includes(orientation) ? current.filter((item) => item !== orientation) : [...current, orientation],
              );
              setPanelCount(null);
            }}
            onBedrooms={(next) => {
              setBedrooms(next);
              setBatteryKwh(null);
            }}
            onBatteryOnly={() => {
              setBatteryOnly(true);
              setSmartOffPeak(true);
              setBatteryKwh(null);
              setStep("estimate");
            }}
            onBack={() => setStep("pin")}
            onNext={() => {
              setBatteryOnly(false);
              setStep("estimate");
            }}
          />
        ) : null}
        {step === "estimate" && quote ? (
          <EstimateStep
            quote={quote}
            bedrooms={bedrooms}
            panelTouched={panelCount !== null}
            onPanelCount={setPanelCount}
            onIncludeBattery={setIncludeBattery}
            onBatteryKwh={setBatteryKwh}
            onSmartOffPeak={setSmartOffPeak}
            onBedrooms={(next) => {
              setBedrooms(next);
              setBatteryKwh(null);
            }}
            onBack={() => setStep("roof")}
            onSurvey={() => setStep("survey")}
            onQuoteCheck={() => setStep("check")}
            onPrint={() => setStep("summary")}
            siteChecks={siteChecksCard}
            evCharger={evCharger}
            heatPump={heatPump}
            workFromHome={workFromHome}
            onEvCharger={() => {
              setEvCharger((value) => !value);
              setPanelCount(null);
            }}
            onHeatPump={() => {
              setHeatPump((value) => !value);
              setPanelCount(null);
            }}
            onWorkFromHome={() => setWorkFromHome((value) => !value)}
            onSave={() => {
              setSaveForced(true);
              window.setTimeout(() => {
                document.getElementById("save-estimate")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }, 50);
            }}
            savePrompt={
              showSave ? (
                <SaveCard
                  quote={quote}
                  addressLabel={address?.label ?? null}
                  postcode={address?.postcode ?? null}
                  onDismiss={() => {
                    setSaveDismissed(true);
                    setSaveForced(false);
                  }}
                />
              ) : null
            }
          />
        ) : null}
        {step === "summary" && quote ? (
          <SummarySheet
            quote={quote}
            addressLabel={address?.label ?? envelope?.addressLabel ?? null}
            postcode={address?.postcode ?? null}
            onBack={() => setStep("estimate")}
            onSurvey={() => setStep("survey")}
            onQuoteCheck={() => setStep("check")}
            verifiedLabel={verifiedLabel}
            siteChecks={siteChecksCard}
          />
        ) : null}
        {step === "survey" ? (
          <SurveyForm
            quote={quote}
            addressLabel={address?.label ?? envelope?.addressLabel ?? null}
            postcode={address?.postcode ?? null}
            onBack={() => setStep("estimate")}
            onDone={() => {
              setThanksKind("site-survey");
              setStep("thanks");
            }}
          />
        ) : null}
        {step === "check" ? (
          <QuoteCheckForm
            addressLabel={address?.label ?? null}
            postcode={address?.postcode ?? null}
            onBack={() => setStep("estimate")}
            onDone={() => {
              setThanksKind("quote-check");
              setStep("thanks");
            }}
          />
        ) : null}
        {step === "thanks" ? <Thanks kind={thanksKind} onRestart={restart} /> : null}
      </Shell>

      {helpOpen ? <HelpDialog onClose={() => setHelpOpen(false)} /> : null}
    </>
  );
}
