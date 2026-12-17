// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: fila de gráficos (presupuesto, ritmo, ahorro,
//     deudas y suscripciones) según el método de Ajustes; al tocar uno se
//     abre su análisis
//  2. Gastos del mes: las 5 categorías con más gasto (barras horizontales)
// Las dos primeras permiten cambiar entre el mes actual y el mes anterior.
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { analyzeFinances, AnalysisMonth, Status, Seccion, getAnalysisPeriod } from '../../../services/financialAdvisorService';
import { Pie3D } from './Pie3D';
import { CheckCircle2, Circle } from 'lucide-react';
import { getIconComponent } from '../../../components/ui/IconPicker';

const SLIDES = ['Análisis de finanzas', 'Gastos del mes', 'Portafolio'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const AnalysisCarousel: React.FC = () => {
  const { data, summary, baseCurrency, hideBalances } = useFinance();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null); // Porción tocada en la torta

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const [month, setMonth] = useState<AnalysisMonth>('actual'); // Mes analizado: actual o anterior
  const [open, setOpen] = useState<'presupuesto' | 'ritmo' | 'ahorro' | 'deudas' | 'suscripciones' | null>(null); // Detalle desplegado
  const analysis = useMemo(
    () => analyzeFinances(data, now, month),
    [data, month, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const categories = analysis.categorias;
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));

  // Barras: las 5 categorías con más gasto del mes elegido (compras con tarjeta por su valor total, sin pagos a tarjetas); el ancho es relativo a la mayor
  const bars = categories.slice(0, 5);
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

  // ---------- Selector de mes (actual / anterior), compartido por Finanzas y Gastos del mes ----------
  const monthSwitch = (
    <div className="-mt-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex gap-1 border border-slate-200 dark:border-slate-700/60">
      {(['anterior', 'actual'] as AnalysisMonth[]).map(m => (
        <button
          key={m}
          type="button"
          onClick={() => setMonth(m)}
          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            month === m ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          {getAnalysisPeriod(now, m).label}
          <span className={`ml-1 text-[10px] font-semibold ${month === m ? 'text-blue-100' : 'text-slate-400'}`}>
            {m === 'actual' ? 'actual' : 'anterior'}
          </span>
        </button>
      ))}
    </div>
  );

  // ---------- Análisis de finanzas ----------
  const a = analysis;
  const sinBase = a.ingresoBase <= 0;

  const pctLabel = (v: number) =>
    Math.abs(v) >= 1000 ? '>999%' : `${Math.abs(v) >= 10 ? Math.round(v) : v.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`;
  const pts = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1 });

  const STATUS_COLOR: Record<Status, string> = { good: '#10b981', warn: '#f59e0b', bad: '#e11d48', info: '#3b82f6' };
  const STATUS_TEXT: Record<Status, string> = {
    good: 'text-emerald-600 dark:text-emerald-400',
    warn: 'text-amber-600 dark:text-amber-400',
    bad: 'text-rose-600 dark:text-rose-400',
    info: 'text-blue-600 dark:text-blue-400',
  };
  // Color de cada grupo del método: el mismo en el anillo, el punto del título y la barra
  const GRUPO_COLOR: Record<string, string> = { 'Gastos fijos': '#3b82f6', 'Gastos variables': '#f59e0b', Necesidades: '#8b5cf6', Gastos: '#3b82f6' };
  const colorGrupo = (label: string, i: number) => GRUPO_COLOR[label] || ['#3b82f6', '#f59e0b', '#8b5cf6'][i % 3];
  const SECCION_LABEL: Record<Seccion, string> = { vivienda: 'Vivienda', obligaciones: 'Obligaciones', tarjetas: 'Otros gastos' };
  const R = 30;
  const CIRC = 2 * Math.PI * R;

  // ----- Presupuesto: anillo con un segmento por grupo del método; lo que queda gris es lo libre -----
  const p = a.presupuesto;
  const montoGrupo = (g: { secciones: Seccion[] }) => g.secciones.reduce((t, k) => t + p.secciones[k].monto, 0);
  const ringPresupuesto = (size: number) => {
    const escala = Math.max(a.ingresoBase, p.total) || 1; // Si se supera el ingreso, el anillo se llena completo
    let offset = 0;
    return (
      <svg width={size} height={size} viewBox="0 0 74 74" className="text-slate-900 dark:text-white flex-shrink-0">
        <circle cx="37" cy="37" r={R} fill="none" strokeWidth="9" className="stroke-slate-200 dark:stroke-slate-700" />
        {p.grupos.map((g, i) => {
          const len = (montoGrupo(g) / escala) * CIRC;
          const el = len > 0 ? (
            <circle key={g.label} cx="37" cy="37" r={R} fill="none" stroke={colorGrupo(g.label, i)} strokeWidth="9"
              strokeDasharray={`${len} ${CIRC}`} strokeDashoffset={-offset} transform="rotate(-90 37 37)" />
          ) : null;
          offset += len;
          return el;
        })}
        <text x="37" y={size > 60 ? 38 : 42} textAnchor="middle" fontSize={size > 60 ? 14 : 16} fontWeight="800" fill="currentColor">{sinBase ? '—' : pctLabel(p.pct)}</text>
        {size > 60 && <text x="37" y="48" textAnchor="middle" fontSize="6.5" className="fill-slate-500 dark:fill-slate-400">del ingreso</text>}
      </svg>
    );
  };

  // Barra de cumplimiento: la marca es el tope del método
  const metaBar = (pct: number, meta: number, color: string) => {
    const max = Math.max(meta * 1.5, pct) || 1;
    return (
      <div className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (pct / max) * 100)}%`, backgroundColor: color }} />
        <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-slate-700 dark:bg-slate-200" style={{ left: `${(meta / max) * 100}%` }} />
      </div>
    );
  };

  // ----- Ritmo: ingresos y gastos acumulados día a día -----
  const r = a.ritmo;
  // dias: días que abarca el eje (el mes completo, o solo los transcurridos en la miniatura)
  const lineas = (W: number, H: number, grosor: number, dias: number) => {
    const max = Math.max(1, ...r.ingresosAcum, ...r.gastosAcum);
    const x = (i: number) => (dias > 1 ? (i / (dias - 1)) * W : 0);
    const y = (v: number) => H - (v / max) * (H - grosor);
    const line = (arr: number[]) => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return (
      <>
        <line x1="0" y1={H} x2={W} y2={H} strokeWidth="1" className="stroke-slate-200 dark:stroke-slate-700" />
        <polyline points={line(r.ingresosAcum)} fill="none" stroke="#10b981" strokeWidth={grosor} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line(r.gastosAcum)} fill="none" stroke="#e11d48" strokeWidth={grosor} strokeLinejoin="round" strokeLinecap="round" />
      </>
    );
  };
  // Regla del gráfico de ritmo: valores redondos hasta el máximo acumulado
  const maxRitmo = Math.max(1, ...r.ingresosAcum, ...r.gastosAcum);
  const escalaRitmo = (() => {
    const bruto = maxRitmo / 3;
    const pot = 10 ** Math.floor(Math.log10(bruto));
    const m = bruto / pot;
    const paso = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * pot;
    const out: number[] = [];
    for (let v = paso; v <= maxRitmo * 1.0001; v += paso) out.push(v);
    return out;
  })();
  const compacto = (v: number) => {
    if (hideBalances) return '•••';
    if (v >= 1e6) return `$${(v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`;
    if (v >= 1e3) return `$${Math.round(v / 1e3)}k`;
    return `$${Math.round(v)}`;
  };
  const EJE = 38;
  const mes = MESES_CORTOS[new Date(now.getFullYear(), now.getMonth() - (month === 'actual' ? 0 : 1), 1).getMonth()];

  // ----- Ahorro: batería vertical que se llena hasta la meta del método -----
  const h = a.ahorro;
  const carga = h.meta > 0 ? Math.min(100, Math.max(0, (h.pct / h.meta) * 100)) : 0;
  const bateria = (
    <svg width="28" height="46" viewBox="0 0 28 46" className="flex-shrink-0">
      <rect x="9" y="0" width="10" height="5" rx="1.5" className="fill-slate-300 dark:fill-slate-600" />
      <rect x="2" y="5" width="24" height="39" rx="5" fill="none" strokeWidth="3" className="stroke-slate-300 dark:stroke-slate-600" />
      {carga > 0 && <rect x="6" y={9 + (31 * (100 - carga)) / 100} width="16" height={(31 * carga) / 100} rx="2.5" fill={STATUS_COLOR[h.status]} />}
    </svg>
  );

  // ----- Suscripciones: velocímetro con zonas sana, moderada y alta -----
  const s = a.suscripciones;
  const gMax = s.moderado * 1.5 || 1;
  const polar = (v: number, rad: number) => {
    const ang = Math.PI * (1 - Math.min(1, Math.max(0, v / gMax)));
    return [40 + rad * Math.cos(ang), 40 - rad * Math.sin(ang)];
  };
  const arco = (v1: number, v2: number) => {
    const [x1, y1] = polar(v1, 32);
    const [x2, y2] = polar(v2, 32);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A 32 32 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const [nx, ny] = polar(sinBase ? 0 : s.pct, 24);
  const velocimetro = (
    <svg width="60" height="34" viewBox="0 0 80 45" className="text-slate-900 dark:text-white flex-shrink-0">
      <path d={arco(0, s.sano)} fill="none" stroke="#10b981" strokeWidth="9" />
      <path d={arco(s.sano, s.moderado)} fill="none" stroke="#f59e0b" strokeWidth="9" />
      <path d={arco(s.moderado, gMax)} fill="none" stroke="#e11d48" strokeWidth="9" />
      {!sinBase && <line x1="40" y1="40" x2={nx} y2={ny} stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />}
      <circle cx="40" cy="40" r="4.5" fill="currentColor" />
    </svg>
  );
  const SUBS_TEXT: Record<Status, string> = { good: 'Sano', warn: 'Moderado', bad: 'Alto', info: 'Sin ingreso base' };

  // ----- Deudas: un check por deuda por pagar -----
  const d = a.deudas;
  const checks = d.total === 0 ? (
    <span className="text-sm font-bold text-slate-400 dark:text-slate-500">—</span>
  ) : (
    <div className="flex flex-wrap justify-center gap-1 max-w-[56px]">
      {d.items.slice(0, 6).map((it, i) => it.pagada
        ? <CheckCircle2 key={i} className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        : <Circle key={i} className="w-4 h-4 text-slate-300 dark:text-slate-600" />)}
      {d.total > 6 && <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">+{d.total - 6}</span>}
    </div>
  );

  // ----- Detalle de cada gráfico -----
  type Panel = 'presupuesto' | 'ritmo' | 'ahorro' | 'deudas' | 'suscripciones';
  const toggle = (k: Panel) => setOpen(open === k ? null : k);
  const kpi = (label: string, value: string, color = 'text-slate-900 dark:text-white', sub?: string) => (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 min-w-0">
      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xs font-bold font-mono truncate ${color}`}>{value}</p>
      {sub && <p className="text-[10px] text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  );

  const paneles: Record<Panel, { title: string; valor?: React.ReactNode; body: () => React.ReactNode }> = {
    presupuesto: {
      title: 'Presupuesto',
      body: () => (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {ringPresupuesto(96)}
            <div className="flex-1 min-w-0 space-y-3">
              {p.grupos.map((g, i) => {
                const max = Math.max(g.meta * 1.5, g.pct) || 1;
                const marca = (g.meta / max) * 100;
                const color = colorGrupo(g.label, i);
                return (
                  <div key={g.label}>
                    {/* Título, valor de cada categoría y total con el % usado */}
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                      <span className="leading-tight">{g.label}</span>
                    </span>
                    {g.secciones.map(k => (
                      <div key={k} className="flex justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        <span>{SECCION_LABEL[k]}</span>
                        <span className="font-mono">{money(p.secciones[k].monto)}</span>
                      </div>
                    ))}
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="text-xs font-mono font-bold text-slate-800 dark:text-white">{money(montoGrupo(g))}</span>
                      <span className={`text-xs font-mono font-bold flex-shrink-0 ${STATUS_TEXT[g.status]}`}>{sinBase ? '—' : `Usas ${pctLabel(g.pct)}`}</span>
                    </div>
                    {metaBar(sinBase ? 0 : g.pct, g.meta, color)}
                    {/* Etiqueta del límite, bajo la línea de la barra */}
                    <div className="relative h-3.5 mt-0.5">
                      <span
                        className="absolute text-[9px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                        style={marca > 60 ? { right: `${100 - marca}%` } : { left: `${marca}%`, transform: 'translateX(-50%)' }}
                      >
                        Límite {g.meta}%
                      </span>
                    </div>
                  </div>
                );
              })}
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-white">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 bg-slate-200 dark:bg-slate-700" />
                  Libre
                </span>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono font-bold text-slate-800 dark:text-white">{money(p.libre)}</span>
                  <span className={`font-mono font-bold ${STATUS_TEXT[p.pct <= 100 ? 'good' : 'bad']}`}>{sinBase ? '—' : pctLabel(100 - p.pct)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ),
    },
    ritmo: {
      title: 'Ritmo de gasto',
      body: () => (
        <div className="space-y-2">
          <div className="flex gap-3 text-[10px] font-semibold">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-500" />Ingresos</span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="w-2.5 h-0.5 bg-rose-600" />Gastos</span>
          </div>
          <svg viewBox="0 0 300 110" width="100%" height="110" className="overflow-visible">
            {/* Regla: líneas guía con su valor */}
            {escalaRitmo.map(t => {
              const y = 96 - (t / maxRitmo) * (96 - 2.5);
              return (
                <g key={t}>
                  <line x1={EJE} y1={y} x2="300" y2={y} strokeWidth="1" strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
                  <text x={EJE - 4} y={y + 3} fontSize="9.5" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">{compacto(t)}</text>
                </g>
              );
            })}
            <text x={EJE - 4} y="99" fontSize="9.5" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">0</text>
            <g transform={`translate(${EJE} 0)`}>{lineas(300 - EJE, 96, 2.5, a.diasMes)}</g>
            <text x={EJE} y="110" fontSize="9" className="fill-slate-500 dark:fill-slate-400">1 {mes}</text>
            <text x="300" y="110" fontSize="9" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">{a.diasMes} {mes}</text>
          </svg>
          <div className="grid grid-cols-2 gap-1.5">
            {kpi('Ingresado', money(r.ingresos), 'text-emerald-600 dark:text-emerald-400')}
            {kpi('Gastado', money(r.gastos), 'text-rose-600 dark:text-rose-400')}
            {kpi('Promedio por día', money(r.promedioDiario))}
            {r.proyeccion != null
              ? kpi('Proyección al cierre', money(r.proyeccion), STATUS_TEXT[r.ingresos > 0 && r.proyeccion > r.ingresos ? 'bad' : 'info'])
              : kpi('Balance', money(r.ingresos - r.gastos), STATUS_TEXT[r.ingresos - r.gastos >= 0 ? 'good' : 'bad'])}
          </div>
        </div>
      ),
    },
    ahorro: {
      title: 'Ahorro e inversión',
      body: () => (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {kpi('Ahorrado', money(h.neto), STATUS_TEXT[h.status], sinBase ? undefined : `${pctLabel(h.pct)} de tu ingreso`)}
            {kpi('Meta del método', money((a.ingresoBase * h.meta) / 100), 'text-slate-900 dark:text-white', `${h.meta}% de tu ingreso`)}
          </div>
          {h.cuentas.map((c, i) => (
            <div key={i} className="flex justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-200 truncate">{c.name}</span>
              <span className={`font-mono font-semibold flex-shrink-0 ${STATUS_TEXT[c.neto >= 0 ? 'good' : 'bad']}`}>{c.neto > 0 ? '+' : ''}{money(c.neto)}</span>
            </div>
          ))}
        </div>
      ),
    },
    deudas: {
      title: 'Deudas',
      valor: <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{d.pagadas} de {d.total} {d.total === 1 ? 'pagada' : 'pagadas'}</span>,
      body: () => (
        <div className="space-y-3">
          {d.items.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No hay deudas por pagar en la sección Deudas.</p> : d.items.map((it, i) => (
            <div key={i}>
              <div className="flex items-center gap-2">
                {it.pagada
                  ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
                  : <Circle className="w-4 h-4 flex-shrink-0 text-slate-300 dark:text-slate-600" />}
                <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{it.name}</p>
              </div>
              <div className="mt-1 ml-6 grid grid-cols-3 gap-2 text-[10px]">
                {[
                  { label: 'Saldo', value: money(it.saldo) },
                  { label: 'Pagado este mes', value: money(it.pagadoMes) },
                  {
                    label: 'Termina',
                    value: it.cuotasRestantes === 0 ? 'Saldada' : it.cuotasRestantes == null ? 'Sin abonos' : it.fin,
                    extra: it.cuotasRestantes ? `en ${it.cuotasRestantes} ${it.cuotasRestantes === 1 ? 'mes' : 'meses'}` : undefined,
                  },
                ].map(x => (
                  <div key={x.label} className="min-w-0 leading-tight">
                    <p className="text-slate-500 dark:text-slate-400">{x.label}</p>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-100 truncate">{x.value}</p>
                    {x.extra && <p className="text-slate-500 dark:text-slate-400">{x.extra}</p>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ),
    },
    suscripciones: {
      title: 'Suscripciones',
      valor: <span className={`font-mono font-bold text-sm ${STATUS_TEXT[s.status]}`}>{sinBase ? '—' : `${pctLabel(s.pct)} de tu ingreso · ${SUBS_TEXT[s.status]}`}</span>,
      body: () => (
        <div className="space-y-1.5">
          {s.items.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No hay suscripciones registradas.</p> : s.items.map((it, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="text-slate-700 dark:text-slate-200 truncate">{it.name}</span>
                {it.anual && <span className="px-1.5 rounded-md text-[9px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex-shrink-0">anual</span>}
              </span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100 flex-shrink-0">{money(it.mensual)}/mes</span>
            </div>
          ))}
          <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-700 text-xs">
            <span className="font-bold text-slate-800 dark:text-white">Total</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{money(s.mensual)}/mes</span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-semibold">
            <span className="text-emerald-600 dark:text-emerald-400">Sano ≤{pts(s.sano)}%</span>
            <span className="text-amber-600 dark:text-amber-400">Moderado ≤{pts(s.moderado)}%</span>
            <span className="text-rose-600 dark:text-rose-400">Alto &gt;{pts(s.moderado)}%</span>
          </div>
        </div>
      ),
    },
  };

  // ----- Recuadros: solo el gráfico y el título -----
  const tiles: { k: Panel; title: string; visual: React.ReactNode }[] = [
    { k: 'presupuesto', title: 'Presupuesto', visual: ringPresupuesto(48) },
    {
      k: 'ritmo', title: 'Ritmo',
      visual: <svg viewBox="0 0 56 36" width="56" height="36" className="overflow-visible">{lineas(56, 36, 2.5, a.diasTranscurridos)}</svg>,
    },
    { k: 'ahorro', title: 'Ahorro', visual: bateria },
    { k: 'deudas', title: 'Deudas', visual: checks },
    { k: 'suscripciones', title: 'Suscripciones', visual: velocimetro },
  ];

  const slideFinanzas = (
    <>
      {monthSwitch}

      {/* Fila deslizable de gráficos; al tocar uno se abre su análisis */}
      <div className="-mx-4 px-4 flex gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tiles.map(t => (
          <button
            key={t.k}
            type="button"
            onClick={() => toggle(t.k)}
            aria-expanded={open === t.k}
            className={`w-[84px] flex-shrink-0 rounded-2xl border px-1 pt-2 pb-1.5 flex flex-col items-center transition-colors ${
              open === t.k
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                : 'border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <div className="h-12 flex items-center justify-center">{t.visual}</div>
            <p className="mt-1 text-[10px] font-bold text-slate-800 dark:text-white truncate max-w-full">{t.title}</p>
          </button>
        ))}
      </div>

      {open ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{paneles[open].title}</p>
            {paneles[open].valor && <span>{paneles[open].valor}</span>}
          </div>
          {paneles[open].body()}
        </div>
      ) : (
        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">Toca un gráfico para ver su análisis</p>
      )}
    </>
  );

  // ---------- Gastos por categoría (lista de barras horizontales) ----------
  const slideCategorias = (
    <>
      {monthSwitch}
      {bars.length === 0 ? (
        empty('Aún no hay gastos en este mes.')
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
                  <span className="font-bold text-slate-800 dark:text-white truncate">{c.label}</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 flex-shrink-0">{money(c.total)}</span>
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

  // Alto fijo: ocupa todo el espacio de la ventana; lo que no cabe se desliza hacia abajo
  return (
    <div className="h-full flex flex-col">
      {/* Título de la tarjeta visible */}
      <div className="px-4 pt-3 flex items-center justify-between gap-2 min-h-[30px]">
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate">
          {active === 0 ? `Método ${analysis.metodo.label}` : SLIDES[active]}
        </p>
      </div>

      {/* Contenedor deslizable con ajuste por tarjeta */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Pista: [clon de la última, ...tarjetas, clon de la primera] para deslizar sin fin */}
        {track.map((slide, i) => (
          <section key={i} className="w-full h-full flex-shrink-0 snap-center snap-always p-4 space-y-3 overflow-y-auto overscroll-y-contain [scrollbar-width:thin]">
            {slide}
          </section>
        ))}
      </div>

      {/* Indicador de tarjetas (puntos) */}
      <div className="flex justify-center gap-2 pt-2 pb-3 border-t border-slate-100 dark:border-slate-800">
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
