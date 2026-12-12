"use client";

import { metresPerPixel, offsetLatLng, type LatLng, type SelectedPanel } from "@luminasset/estimator-core";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

interface RoofMapProps {
  center: LatLng;
  interactive?: boolean;
  onCenterChange?: (center: LatLng) => void;
  panels?: SelectedPanel[];
  showCrosshair?: boolean;
  caption?: string;
  overlay?: ReactNode;
}

const TILE = 256;

function worldPoint(latitude: number, longitude: number, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const x = ((longitude + 180) / 360) * scale;
  const sine = Math.min(Math.max(Math.sin((latitude * Math.PI) / 180), -0.9999), 0.9999);
  const y = (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function RoofMap({
  center,
  interactive = false,
  onCenterChange,
  panels = [],
  showCrosshair = false,
  caption,
  overlay,
}: RoofMapProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 640, height: 720 });
  const [zoom, setZoom] = useState(19);
  const minZoom = 17;
  const maxZoom = 19;
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const [tilesFailed, setTilesFailed] = useState(false);
  const tileErrors = useRef(0);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setSize({
        width: Math.max(1, entry.contentRect.width),
        height: Math.max(1, entry.contentRect.height),
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const tiles = useMemo(() => {
    const world = worldPoint(center.latitude, center.longitude, zoom);
    const left = world.x - size.width / 2;
    const top = world.y - size.height / 2;
    const max = 2 ** zoom - 1;
    const x0 = Math.floor(left / TILE);
    const y0 = Math.floor(top / TILE);
    const x1 = Math.floor((left + size.width) / TILE);
    const y1 = Math.floor((top + size.height) / TILE);
    const list: Array<{ key: string; href: string; x: number; y: number }> = [];
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        if (y < 0 || y > max) continue;
        const wrapped = ((x % (max + 1)) + (max + 1)) % (max + 1);
        list.push({
          key: `${zoom}-${x}-${y}`,
          href: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${wrapped}`,
          x: x * TILE - left,
          y: y * TILE - top,
        });
      }
    }
    return list;
  }, [center.latitude, center.longitude, size.height, size.width, zoom]);

  const world = worldPoint(center.latitude, center.longitude, zoom);
  const metres = metresPerPixel(center.latitude, zoom);

  function commitDrag() {
    const current = drag.current;
    drag.current = null;
    if (!current || !onCenterChange) {
      setShift({ x: 0, y: 0 });
      return;
    }
    const next = offsetLatLng(center, (-current.dx * metresPerPixel(center.latitude, zoom)), current.dy * metres);
    setShift({ x: 0, y: 0 });
    onCenterChange(next);
  }

  return (
    <div
      ref={frame}
      className={`relative h-full w-full overflow-hidden bg-charcoal ${interactive ? "cursor-grab touch-none" : ""}`}
      onPointerDown={(event) => {
        if (!interactive) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const dx = event.clientX - drag.current.x;
        const dy = event.clientY - drag.current.y;
        drag.current.dx = dx;
        drag.current.dy = dy;
        setShift({ x: dx, y: dy });
      }}
      onPointerUp={commitDrag}
      onPointerCancel={commitDrag}
    >
      {!tilesFailed ? (
        <div className="absolute inset-0" style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}>
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.href}
              alt=""
              draggable={false}
              className="absolute max-w-none select-none"
              style={{ left: tile.x, top: tile.y, width: TILE, height: TILE }}
              onError={() => {
                tileErrors.current += 1;
                if (tileErrors.current >= 4) setTilesFailed(true);
              }}
            />
          ))}
          {panels.map((panel, index) => {
            const point = worldPoint(panel.latitude, panel.longitude, zoom);
            const left = size.width / 2 + (point.x - world.x);
            const top = size.height / 2 + (point.y - world.y);
            const width = Math.max(7, panel.widthMetres / metres);
            const height = Math.max(5, panel.heightMetres / metres);
            return (
              <span
                key={`${panel.latitude}-${panel.longitude}-${index}`}
                className="absolute border border-paper/80 bg-gold/85 shadow"
                style={{
                  left,
                  top,
                  width,
                  height,
                  transform: `translate(-50%, -50%) rotate(${panel.azimuthDegrees}deg)`,
                }}
              />
            );
          })}
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_center,#3a3126,transparent_62%),#1b1713] p-8 text-center text-paper">
          <div>
            <p className="font-display text-3xl text-gold-bright">Roof pin</p>
            <p className="mx-auto mt-2 max-w-xs text-sm text-paper/80">
              Satellite imagery did not load. You can still confirm this pin. The roof plan shows the suggested panels.
            </p>
          </div>
        </div>
      )}

      {showCrosshair ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
          <div className="relative h-16 w-16">
            <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-gold-bright shadow" />
            <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-gold-bright shadow" />
            <span className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gold-bright" />
          </div>
        </div>
      ) : null}

      {caption ? (
        <p className="pointer-events-none absolute left-1/2 top-4 z-10 max-w-[16rem] -translate-x-1/2 rounded-full bg-ink/80 px-4 py-2 text-center text-sm text-paper lg:top-16">
          {caption}
        </p>
      ) : null}

      {overlay}

      <div className="absolute bottom-3 right-3 z-10 flex gap-2">
        <button
          type="button"
          className="h-10 w-10 rounded-full bg-paper text-lg font-semibold text-ink disabled:opacity-40"
          aria-label="Zoom out"
          disabled={zoom <= minZoom}
          onClick={() => setZoom((value) => Math.max(minZoom, value - 1))}
        >
          −
        </button>
        <button
          type="button"
          className="h-10 w-10 rounded-full bg-paper text-lg font-semibold text-ink disabled:opacity-40"
          aria-label="Zoom in"
          disabled={zoom >= maxZoom}
          onClick={() => setZoom((value) => Math.min(maxZoom, value + 1))}
        >
          +
        </button>
      </div>
      <p className="pointer-events-none absolute bottom-4 right-28 z-10 max-w-[9rem] text-right text-[10px] leading-snug text-paper/90">
        Imagery: Esri, Maxar, Earthstar Geographics
      </p>
    </div>
  );
}
