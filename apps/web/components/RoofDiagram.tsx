"use client";

import { roofSchematic, type CompassOrientation, type RoofAnalysis } from "@luminasset/estimator-core";

export function RoofDiagram({
  analysis,
  onToggle,
}: {
  analysis: RoofAnalysis;
  onToggle?: (orientation: CompassOrientation) => void;
}) {
  const model = roofSchematic(analysis);
  return (
    <svg viewBox={model.viewBox} className="h-full w-full" role="img" aria-label="Roof plan. Tap a sunny slope to include it or leave it out.">
      <rect width="100" height="100" fill="#0b0b0c" rx="2" />
      <text x="6" y="8" fill="#e6cd8d" fontSize="4.5" fontFamily="sans-serif">
        N
      </text>
      {model.shapes.map((shape) => {
        const cx = shape.points.reduce((sum, point) => sum + point.x, 0) / shape.points.length;
        const cy = shape.points.reduce((sum, point) => sum + point.y, 0) / shape.points.length;
        const fill =
          shape.kind === "panel" ? "#c6a15a" : shape.kind === "slope" ? "rgba(198,161,90,0.35)" : "transparent";
        const stroke = shape.kind === "off" || shape.kind === "unused" ? "#8d8478" : "#f4e7c4";
        return (
          <g
            key={shape.id}
            data-testid={shape.kind === "panel" ? undefined : `plan-${shape.orientation}`}
            onClick={() => {
              if (!onToggle || shape.kind === "unused") return;
              onToggle(shape.orientation);
            }}
            style={{ cursor: onToggle && shape.kind !== "unused" ? "pointer" : undefined }}
          >
            <polygon
              points={shape.points.map((point) => `${point.x},${point.y}`).join(" ")}
              fill={fill}
              stroke={stroke}
              strokeDasharray={shape.kind === "unused" || shape.kind === "off" ? "1.4 0.9" : undefined}
              strokeWidth={shape.kind === "panel" ? 0.35 : 0.55}
            />
            {shape.kind !== "panel" ? (
              <text x={cx} y={cy + 1} textAnchor="middle" fill={shape.kind === "unused" ? "#8d8478" : "#f4e7c4"} fontSize="3.3" fontFamily="sans-serif">
                {shape.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
