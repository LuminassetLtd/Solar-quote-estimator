import { roofSchematic, type RoofAnalysis } from "@luminasset/estimator-core";

export function RoofDiagram({ analysis }: { analysis: RoofAnalysis }) {
  const model = roofSchematic(analysis);
  return (
    <svg viewBox={model.viewBox} className="h-full w-full" role="img" aria-label="Roof plan with suggested panels">
      <rect width="100" height="100" fill="#1b1713" rx="2" />
      <text x="8" y="10" fill="#e6cd8d" fontSize="5" fontFamily="sans-serif">
        N
      </text>
      {model.shapes.map((shape) => (
        <polygon
          key={shape.id}
          points={shape.points.map((point) => `${point.x},${point.y}`).join(" ")}
          fill={shape.kind === "panel" ? "#c6a15a" : "transparent"}
          stroke={shape.kind === "panel" ? "#f4e7c4" : "#8d8478"}
          strokeDasharray={shape.kind === "unused" ? "1.4 0.9" : undefined}
          strokeWidth={shape.kind === "panel" ? 0.35 : 0.45}
        />
      ))}
    </svg>
  );
}
