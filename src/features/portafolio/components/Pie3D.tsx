// =============================================================
// Torta isométrica (3D) en SVG puro.
// Dibuja la pared frontal del cilindro (más oscura) y luego la
// cara superior de cada porción, con el porcentaje encima.
// =============================================================
import React from 'react';

export interface Pie3DSlice {
  label: string;
  value: number;
  color: string;
}

interface Props {
  slices: Pie3DSlice[];
  onSelect?: (index: number | null) => void;
  selected?: number | null;
}

// Geometría del dibujo (unidades del viewBox)
const W = 300;
const H = 200;
const CX = W / 2;
const CY = 85;
const RX = 125;           // radio horizontal
const RY = 62;            // radio vertical (aplanado isométrico)
const DEPTH = 26;         // grosor de la torta
const TAU = Math.PI * 2;

/** Oscurece un color hex en el factor indicado (0–1). */
function shade(hex: string, factor: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Punto sobre la elipse para el ángulo `a` y desplazamiento vertical `dy`. */
const pt = (a: number, dy = 0, k = 1) => ({ x: CX + RX * k * Math.cos(a), y: CY + RY * k * Math.sin(a) + dy });

export const Pie3D: React.FC<Props> = ({ slices, onSelect, selected = null }) => {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (total <= 0) return null;

  // Ángulos de cada porción; se empieza arriba (−90°) en sentido horario
  let acc = -Math.PI / 2;
  const arcs = slices.map((s, i) => {
    const sweep = (Math.max(0, s.value) / total) * TAU;
    const a0 = acc;
    acc += sweep;
    return { ...s, i, a0, a1: acc, sweep };
  });

  // Desplazamiento de la porción seleccionada hacia afuera
  const offset = (arc: typeof arcs[number]) => {
    if (selected !== arc.i || arc.sweep >= TAU - 1e-6) return { dx: 0, dy: 0 };
    const mid = (arc.a0 + arc.a1) / 2;
    return { dx: Math.cos(mid) * 10, dy: Math.sin(mid) * 6 };
  };

  // Paredes frontales: solo la parte del arco con sin(θ) > 0 (frente visible)
  const walls: React.ReactNode[] = [];
  arcs.forEach(arc => {
    // Se revisan los intervalos frontales [0, π] y [2π, 3π] por el desfase inicial
    for (const base of [0, TAU]) {
      const a = Math.max(arc.a0, base);
      const b = Math.min(arc.a1, base + Math.PI);
      if (b <= a) continue;
      const { dx, dy } = offset(arc);
      const t0 = pt(a), t1 = pt(b), b1 = pt(b, DEPTH), b0 = pt(a, DEPTH);
      walls.push(
        <path
          key={`w-${arc.i}-${base}`}
          transform={`translate(${dx} ${dy})`}
          d={`M${t0.x},${t0.y} A${RX},${RY} 0 0 1 ${t1.x},${t1.y} L${b1.x},${b1.y} A${RX},${RY} 0 0 0 ${b0.x},${b0.y} Z`}
          fill={shade(arc.color, 0.68)}
        />
      );
    }
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none" role="img" aria-label="Proporción del portafolio">
      <defs>
        {/* Brillo suave sobre la cara superior */}
        <radialGradient id="pie3dShine" cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
      </defs>

      {/* Sombra en el piso */}
      <ellipse cx={CX} cy={CY + DEPTH + 14} rx={RX * 0.95} ry={RY * 0.45} fill="#000000" opacity={0.18} />

      {/* Paredes laterales */}
      {walls}

      {/* Caras superiores */}
      {arcs.map(arc => {
        const { dx, dy } = offset(arc);
        const full = arc.sweep >= TAU - 1e-6;
        const p0 = pt(arc.a0), p1 = pt(arc.a1);
        const large = arc.sweep > Math.PI ? 1 : 0;
        const d = full
          ? `M${CX - RX},${CY} A${RX},${RY} 0 1 1 ${CX + RX},${CY} A${RX},${RY} 0 1 1 ${CX - RX},${CY} Z`
          : `M${CX},${CY} L${p0.x},${p0.y} A${RX},${RY} 0 ${large} 1 ${p1.x},${p1.y} Z`;
        return (
          <path
            key={`t-${arc.i}`}
            d={d}
            transform={`translate(${dx} ${dy})`}
            fill={arc.color}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth={1.2}
            strokeLinejoin="round"
            onClick={() => onSelect?.(selected === arc.i ? null : arc.i)}
            style={{ cursor: onSelect ? 'pointer' : undefined }}
          />
        );
      })}

      {/* Brillo general */}
      <ellipse cx={CX} cy={CY} rx={RX} ry={RY} fill="url(#pie3dShine)" pointerEvents="none" />

      {/* Porcentajes sobre las porciones (solo si caben) */}
      {arcs.map(arc => {
        const pct = (arc.sweep / TAU) * 100;
        if (pct < 6) return null;
        const { dx, dy } = offset(arc);
        const mid = (arc.a0 + arc.a1) / 2;
        const p = arc.sweep >= TAU - 1e-6 ? { x: CX, y: CY } : pt(mid, 0, 0.62);
        return (
          <text
            key={`l-${arc.i}`}
            x={p.x + dx}
            y={p.y + dy}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={12}
            fontWeight={800}
            fill="#ffffff"
            style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.35)', strokeWidth: 2.5 }}
            pointerEvents="none"
          >
            {pct.toFixed(0)}%
          </text>
        );
      })}
    </svg>
  );
};
