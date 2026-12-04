import { useState } from 'react';
import type { TrendPoint } from '../shared/types';

interface TrendLineChartProps {
  data: TrendPoint[];
  showEscalated?: boolean;
  height?: number;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function TrendLineChart({
  data,
  showEscalated = true,
  height = 240,
}: TrendLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-[#68747C]">
        No incident trend records available for the selected range.
      </div>
    );
  }

  const width = 760;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(
    4,
    ...data.map((d) => Math.max(d.total, d.resolved, d.escalated))
  );
  const yMax = Math.ceil(maxVal * 1.15);

  const toCoords = (selector: (p: TrendPoint) => number) =>
    data.map((d, i) => {
      const x =
        data.length === 1
          ? padLeft + innerW / 2
          : padLeft + (i / (data.length - 1)) * innerW;
      const y = padTop + innerH - (selector(d) / yMax) * innerH;
      return { x, y };
    });

  const totalPts = toCoords((d) => d.total);
  const resolvedPts = toCoords((d) => d.resolved);
  const escalatedPts = toCoords((d) => d.escalated);

  const yTicks = [0, Math.round(yMax / 2), yMax];
  const xStep = Math.max(1, Math.floor(data.length / 6));

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-end gap-5 mb-3 text-xs text-[#68747C]">
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-0.5 bg-[#27323A]" />
          <span>Total Incidents</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-0.5 bg-[#167C72]" />
          <span>AI Resolved</span>
        </div>
        {showEscalated && (
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-[#D97706]" />
            <span>Escalated</span>
          </div>
        )}
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Incident activity trend line chart"
        >
          {yTicks.map((tick) => {
            const y = padTop + innerH - (tick / yMax) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#DDE2E0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#68747C] text-[10px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <path
            d={buildSmoothPath(totalPts)}
            fill="none"
            stroke="#27323A"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d={buildSmoothPath(resolvedPts)}
            fill="none"
            stroke="#167C72"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {showEscalated && (
            <path
              d={buildSmoothPath(escalatedPts)}
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeLinecap="round"
            />
          )}

          {data.map((d, i) => {
            const showTick = i === 0 || i === data.length - 1 || i % xStep === 0;
            const ptT = totalPts[i];
            const ptR = resolvedPts[i];
            const ptE = escalatedPts[i];
            const isHovered = hoverIdx === i;

            return (
              <g key={d.date}>
                {showTick && (
                  <text
                    x={ptT.x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-[#68747C] text-[10px]"
                  >
                    {d.label}
                  </text>
                )}

                {(data.length <= 15 || isHovered) && (
                  <>
                    <circle
                      cx={ptT.x}
                      cy={ptT.y}
                      r={isHovered ? 4.5 : 3}
                      fill="#FFFFFF"
                      stroke="#27323A"
                      strokeWidth="2"
                    />
                    <circle
                      cx={ptR.x}
                      cy={ptR.y}
                      r={isHovered ? 4.5 : 3}
                      fill="#FFFFFF"
                      stroke="#167C72"
                      strokeWidth="2"
                    />
                    {showEscalated && (
                      <circle
                        cx={ptE.x}
                        cy={ptE.y}
                        r={isHovered ? 4.5 : 2.8}
                        fill="#FFFFFF"
                        stroke="#D97706"
                        strokeWidth="1.8"
                      />
                    )}
                  </>
                )}

                <rect
                  x={ptT.x - innerW / Math.max(2, data.length * 2)}
                  y={padTop}
                  width={Math.max(12, innerW / Math.max(1, data.length))}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>

        {hoverIdx !== null && data[hoverIdx] && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#DDE2E0] bg-[#F4F5F3] px-3 py-1.5 text-xs text-[#27323A] tabular-nums">
            <span className="font-medium">{data[hoverIdx].label}</span>
            <div className="flex items-center gap-4">
              <span>Total: {data[hoverIdx].total}</span>
              <span className="text-[#167C72]">AI Resolved: {data[hoverIdx].resolved}</span>
              {showEscalated && (
                <span className="text-[#B45309]">
                  Escalated: {data[hoverIdx].escalated}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
