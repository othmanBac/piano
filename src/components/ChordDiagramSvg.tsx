import React from 'react';
import { GuitarChordDef } from '../types/guitar';

interface ChordDiagramSvgProps {
  chord: GuitarChordDef;
  active?: boolean;
}

export const ChordDiagramSvg: React.FC<ChordDiagramSvgProps> = React.memo(({ chord, active = false }) => {
  const baseFret = chord.baseFret ?? 1;
  const fretCount = 4;
  const width = 96;
  const height = 104;
  const left = 18;
  const top = 22;
  const gridW = 60;
  const gridH = 66;
  const strGap = gridW / 5;
  const fretGap = gridH / fretCount;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-24 w-24 shrink-0"
      aria-label={`${chord.name} chord diagram`}
    >
      {/* Top nut or base fret indicator */}
      {baseFret === 1 ? (
        <rect x={left - 1} y={top - 3} width={gridW + 2} height={3.5} rx={1} fill="currentColor" />
      ) : (
        <text
          x={left - 6}
          y={top + fretGap * 0.65}
          textAnchor="end"
          fontSize="9"
          fontFamily="monospace"
          fill="currentColor"
          opacity={0.75}
        >
          {baseFret}fr
        </text>
      )}

      {/* Horizontal fret lines */}
      {Array.from({ length: fretCount + 1 }, (_, i) => (
        <line
          key={`f${i}`}
          x1={left}
          y1={top + i * fretGap}
          x2={left + gridW}
          y2={top + i * fretGap}
          stroke="currentColor"
          strokeOpacity={0.35}
          strokeWidth={1}
        />
      ))}

      {/* Vertical string lines */}
      {Array.from({ length: 6 }, (_, s) => (
        <line
          key={`s${s}`}
          x1={left + s * strGap}
          y1={top}
          x2={left + s * strGap}
          y2={top + gridH}
          stroke="currentColor"
          strokeOpacity={0.5}
          strokeWidth={1 + (5 - s) * 0.14}
        />
      ))}

      {/* Barre indicator */}
      {chord.barre && (
        <rect
          x={left + chord.barre.fromString * strGap - 4}
          y={top + (chord.barre.fret - baseFret + 0.5) * fretGap - 4}
          width={(chord.barre.toString - chord.barre.fromString) * strGap + 8}
          height={8}
          rx={4}
          fill={active ? '#E5A93C' : 'currentColor'}
          fillOpacity={0.9}
        />
      )}

      {/* Open / Muted / Finger Dots */}
      {chord.frets.map((fret, sIdx) => {
        const x = left + sIdx * strGap;
        if (fret < 0) {
          return (
            <text
              key={`m${sIdx}`}
              x={x}
              y={top - 7}
              textAnchor="middle"
              fontSize="9"
              fontWeight="bold"
              fill="#EF4444"
            >
              ×
            </text>
          );
        }
        if (fret === 0) {
          return (
            <circle
              key={`o${sIdx}`}
              cx={x}
              cy={top - 10}
              r={3.2}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.3}
              opacity={0.8}
            />
          );
        }
        const relFret = fret - baseFret + 1;
        if (relFret < 1 || relFret > fretCount) return null;
        const cy = top + (relFret - 0.5) * fretGap;
        const finger = chord.fingers[sIdx];
        return (
          <g key={`d${sIdx}`}>
            <circle
              cx={x}
              cy={cy}
              r={5.5}
              fill={active ? '#E5A93C' : '#D97706'}
            />
            {finger > 0 && (
              <text
                x={x}
                y={cy + 3}
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="bold"
                fill="#090A0D"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
});
