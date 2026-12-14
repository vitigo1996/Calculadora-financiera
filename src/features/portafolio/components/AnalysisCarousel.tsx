// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: indicadores del mes y consejos
//  2. Gastos del mes: todos los gastos registrados en billetera, por categoría (barras horizontales)
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CreditCard, Repeat, Trophy, Receipt } from 'lucide-react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { getMonthWalletSpending } from '../../../services/analyticsService';
import { analyzeFinances } from '../../../services/financialAdvisorService';
import { Pie3D } from './Pie3D';
import { getIconComponent } from '../../../components/ui/IconPicker';

const SLIDES = ['Análisis de finanzas', 'Gastos del mes', 'Portafolio'];

interface Props {
  totalDisponible: number; // Saldo total de billeteras en moneda base
}

export const AnalysisCarousel: React.FC<Props> = ({ totalDisponible }) => {
  const { data, summary, baseCurrency, hideBalances } = useFinance();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null); // Porción tocada en la torta

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const categories = useMemo(() => getMonthWalletSpending(data, now), [data, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));

  // Barras: categorías con gasto en billetera este mes, de mayor a menor valor; el ancho es relativo a la mayor
  const bars = categories;
  const maxBar = bars[0]?.total || 1;

  // ----- Desplazamiento infinito -----
  // La pista tiene un clon a cada extremo; al llegar a un clon se salta
  // sin animación a la tarjeta real equivalente.
  const N = SLIDES.length;
  const settleTimer = useRef<number | undefined>(undefined);

  // Coloca la pista en una posición sin animación
  const jumpTo = (pos: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.style.scrollSnapType = 'none';
    el.scrollLeft = pos * el.clientWidth;
    // Se restaura el ajuste en el siguiente cuadro
    requestAnimationFrame(() => { el.style.scrollSnapType = ''; });
  };

  // Al montar (y al cambiar el tamaño) se ubica en la primera tarjeta real
  useLayoutEffect(() => {
    jumpTo(1);
    const onResize = () => jumpTo(activeRef.current + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeRef = useRef(0);
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const pos = Math.round(el.scrollLeft / el.clientWidth);
    const real = (pos - 1 + N) % N;
    activeRef.current = real;
    setActive(real);
    // Cuando el deslizamiento termina sobre un clon, salta a la tarjeta real
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const p = Math.round(el.scrollLeft / el.clientWidth);
      if (p === 0) jumpTo(N);
      else if (p === N + 1) jumpTo(1);
    }, 120);
  };

  // Salta a una tarjeta al tocar su punto
  const goTo = (i: number) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ left: (i + 1) * el.clientWidth, behavior: 'smooth' });
  };

  const empty = (text: string) => (
    <div className="h-48 flex items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500 px-6">{text}</div>
  );

  // ---------- Análisis de finanzas: indicadores y consejos ----------
  // ---------- Análisis de finanzas: resumen del periodo ----------
  const analysis = useMemo(
    () => analyzeFinances(data, now),
    [data, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const p = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);

  // Fila de dato puntual: ícono, título y valor
  const fact = (Icon: React.ComponentType<{ className?: string }>, title: string, main: string, detail: string) => (
    <div className="flex items-center gap-3 py-2.5">
      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{title}</p>
        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{main}</p>
      </div>
      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 flex-shrink-0">{detail}</span>
    </div>
  );

  const slideFinanzas = (
    <>
      {/* Periodo analizado: mes anterior hasta el día 14; mes actual desde el 15 */}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
        Periodo: <span className="font-bold text-slate-700 dark:text-slate-200">{analysis.periodLabel}</span>
      </p>

      {/* Distribución de los ingresos en porcentaje */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 p-3 space-y-2.5">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Ingresos</span>
          <span className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">{money(analysis.ingresos)}</span>
        </div>
        {analysis.ingresos > 0 ? (
          <>
            {/* Barra: gastos | ahorros e inversiones | sin usar */}
            <div className="h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700">
              <div className="bg-rose-500" style={{ width: `${Math.min(100, analysis.pctGastos || 0)}%` }} />
              <div className="bg-blue-500" style={{ width: `${Math.min(100, analysis.pctAhorro || 0)}%` }} />
              <div className="bg-emerald-500" style={{ width: `${analysis.pctLibre || 0}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Gastos', value: analysis.pctGastos, dot: 'bg-rose-500' },
                { label: 'Ahorros e inv.', value: analysis.pctAhorro, dot: 'bg-blue-500' },
                { label: 'Disponible', value: analysis.pctLibre, dot: 'bg-emerald-500' },
              ].map(x => (
                <div key={x.label}>
                  <p className="text-base font-extrabold text-slate-900 dark:text-white">{p(x.value)}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${x.dot}`} />{x.label}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Registra tus ingresos para ver en qué porcentaje se reparten.</p>
        )}
      </div>

      {/* Datos puntuales del periodo */}
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {analysis.topCategoria && fact(Trophy, 'Donde más gastaste', analysis.topCategoria.label, money(analysis.topCategoria.total))}
        {analysis.frecuente && fact(Repeat, 'Donde más veces gastaste', analysis.frecuente.label, `${analysis.frecuente.count} ${analysis.frecuente.count === 1 ? 'vez' : 'veces'}`)}
        {analysis.mayorGasto && fact(Receipt, 'Tu gasto más grande', analysis.mayorGasto.name, money(analysis.mayorGasto.amount))}
        {fact(CreditCard, 'Compras con tarjetas', analysis.tarjetas > 0 ? 'Total del periodo' : 'Sin compras', money(analysis.tarjetas))}
      </div>
    </>
  );

  // ---------- Gastos por categoría (lista de barras horizontales) ----------
  const slideCategorias = (
    <>
      {bars.length === 0 ? (
        empty('Aún no hay gastos este mes.')
      ) : (
        <div className="space-y-3">
          {bars.map(c => (
            <div key={c.id} className="flex items-center gap-2.5">
              {/* Ícono de la categoría */}
              <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                {React.createElement(getIconComponent(c.id), { className: 'w-4 h-4' })}
              </div>
              <div className="flex-1 min-w-0">
                {/* Nombre y valor */}
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-white truncate">
                    {c.label} <span className="text-[10px] font-semibold text-slate-400">· {c.count} {c.count === 1 ? 'registro' : 'registros'}</span>
                  </span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 flex-shrink-0">
                    {money(c.total)} <span className="text-[10px] font-sans font-semibold text-slate-400">{c.percentage.toFixed(0)}%</span>
                  </span>
                </div>
                {/* Barra proporcional a la categoría con más gasto */}
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-600 dark:bg-blue-500" style={{ width: `${Math.max(3, (c.total / maxBar) * 100)}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  // ---------- Proporción del portafolio (torta isométrica) ----------
  const slidePortafolio = (
    <>
      {port.items.length === 0 ? (
        empty('Agrega activos en Portafolio para ver su proporción.')
      ) : (
        <>
          <Pie3D
            slices={port.items.map((it: { label: string; valorCOP: number; color: string }) => ({ label: it.label, value: it.valorCOP, color: it.color }))}
            selected={selectedSlice}
            onSelect={setSelectedSlice}
          />
          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
            Total <span className="font-bold font-mono text-slate-900 dark:text-white">{money(port.totalPortafolio)}</span>
          </p>
          <div className="space-y-1.5">
            {port.items.map((item: { id?: string; color: string; label: string; valorCOP: number; percentage: number }, i: number) => (
              <button
                type="button"
                key={item.id || i}
                onClick={() => setSelectedSlice(selectedSlice === i ? null : i)}
                className={`w-full flex items-center justify-between text-xs rounded-xl px-2 py-1.5 transition-colors ${selectedSlice === i ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-3 h-3 rounded-md flex-shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="font-bold text-slate-800 dark:text-white truncate">{item.label}</span>
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-300 flex-shrink-0">
                  {money(item.valorCOP)} · {item.percentage.toFixed(1)}%
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );

  const slides = [slideFinanzas, slideCategorias, slidePortafolio];
  const track = [slides[N - 1], ...slides, slides[0]];

  return (
    <div>
      {/* Título de la tarjeta visible */}
      <div className="px-4 pt-3 flex items-center justify-between gap-2 min-h-[30px]">
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate">
          {SLIDES[active]}
        </p>
      </div>

      {/* Contenedor deslizable con ajuste por tarjeta */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Pista: [clon de la última, ...tarjetas, clon de la primera] para deslizar sin fin */}
        {track.map((slide, i) => (
          <section key={i} className="w-full flex-shrink-0 snap-center snap-always p-4 space-y-3">
            {slide}
          </section>
        ))}
      </div>

      {/* Indicador de tarjetas (puntos) */}
      <div className="flex justify-center gap-2 pb-4">
        {SLIDES.map((s, i) => (
          <button
            key={s}
            type="button"
            aria-label={s}
            onClick={() => goTo(i)}
            className={`h-2 rounded-full transition-all ${i === active ? 'w-6 bg-blue-600' : 'w-2 bg-slate-300 dark:bg-slate-700'}`}
          />
        ))}
      </div>
    </div>
  );
};
