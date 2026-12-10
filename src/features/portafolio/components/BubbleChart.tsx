// =============================================================
// Gráfica de burbujas: cada categoría es un círculo cuyo área es
// proporcional al gasto. Las burbujas se empacan sin solaparse
// alrededor del centro (la más grande en el medio).
// =============================================================
import React, { useMemo } from 'react';
import { getIconComponent } from '../../../components/ui/IconPicker';

export interface Bubble {
  id: string;     // id de categoría (ícono)
  label: string;
  value: number;
  color: string;
}

interface Placed extends Bubble {
  x: number;
  y: number;
  r: number;
}

interface Props {
  items: Bubble[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  formatShort: (v: number) => string;
}

const GAP = 4;        // separación entre burbujas
const MAX_R = 70;     // radio de la burbuja mayor (antes de escalar)
const MIN_R = 20;     // radio mínimo para que el ícono quepa

/** Empaca círculos de forma voraz: cada uno se ubica tangente a otro, lo más cerca posible del centro. */
function pack(items: Bubble[]): Placed[] {
  const maxV = Math.max(...items.map(i => i.value), 1);
  const placed: Placed[] = [];
  for (const it of items) {
    // Área proporcional al valor
    const r = Math.max(MIN_R, MAX_R * Math.sqrt(it.value / maxV));
    if (placed.length === 0) {
      placed.push({ ...it, x: 0, y: 0, r });
      continue;
    }
    let best: { x: number; y: number; d: number } | null = null;
    // Prueba posiciones tangentes a cada burbuja ya ubicada
    for (const p of placed) {
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * Math.PI * 2;
        const x = p.x + (p.r + r + GAP) * Math.cos(a);
        const y = p.y + (p.r + r + GAP) * Math.sin(a);
        const free = placed.every(q => Math.hypot(q.x - x, q.y - y) >= q.r + r + GAP - 0.5);
        if (!free) continue;
        const d = Math.hypot(x * 1.1, y); // leve preferencia vertical para un grupo compacto
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    placed.push({ ...it, x: best ? best.x : 0, y: best ? best.y : 0, r });
  }
  return placed;
}

export const BubbleChart: React.FC<Props> = ({ items, selectedId, onSelect, formatShort }) => {
  const placed = useMemo(() => pack(items), [items]);
  if (placed.length === 0) return null;

  // Caja que contiene todas las burbujas (con margen)
  const minX = Math.min(...placed.map(p => p.x - p.r)) - 6;
  const maxX = Math.max(...placed.map(p => p.x + p.r)) + 6;
  const minY = Math.min(...placed.map(p => p.y - p.r)) - 6;
  const maxY = Math.max(...placed.map(p => p.y + p.r)) + 6;

  return (
    <svg
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      className="w-full h-full select-none"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Gastos por categoría"
    >
      {placed.map(p => {
        const Icon = getIconComponent(p.id);
        const isSel = selectedId === p.id;
        const dim = selectedId !== null && !isSel;
        const iconSize = Math.min(26, p.r * 0.7);
        const showValue = p.r >= 30;
        return (
          <g
            key={p.id}
            onClick={() => onSelect(isSel ? null : p.id)}
            style={{ cursor: 'pointer', transition: 'opacity .2s' }}
            opacity={dim ? 0.45 : 1}
          >
            <circle cx={p.x} cy={p.y} r={p.r} fill={p.color} />
            {/* Brillo superior para dar volumen */}
            <circle cx={p.x - p.r * 0.3} cy={p.y - p.r * 0.35} r={p.r * 0.55} fill="#ffffff" opacity={0.12} />
            {isSel && <circle cx={p.x} cy={p.y} r={p.r + 3} fill="none" stroke="#ffffff" strokeWidth={2.5} />}
            {/* Ícono de la categoría */}
            <foreignObject
              x={p.x - iconSize / 2}
              y={showValue ? p.y - iconSize - 1 : p.y - iconSize / 2}
              width={iconSize}
              height={iconSize}
              pointerEvents="none"
            >
              <Icon className="w-full h-full text-white" />
            </foreignObject>
            {/* Valor corto dentro de la burbuja */}
            {showValue && (
              <text
                x={p.x}
                y={p.y + 14}
                textAnchor="middle"
                fontSize={Math.min(15, p.r * 0.32)}
                fontWeight={800}
                fill="#ffffff"
                pointerEvents="none"
              >
                {formatShort(p.value)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
