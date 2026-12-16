// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: cumplimiento del presupuesto según el método de
//     Ajustes y gráficos de ritmo, ahorro, deudas y suscripciones; cada
//     gráfico despliega su detalle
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
import { Home, ChevronDown, CheckCircle2, Clock } from 'lucide-react';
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
  const [open, setOpen] = useState<'ritmo' | 'ahorro' | 'deudas' | 'suscripciones' | null>(null); // Detalle desplegado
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

  // Montos cortos para los mosaicos: $4,4M · $850K
  const short = (v: number) => {
    if (hideBalances) return '••••';
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (abs >= 1e6) return `${sign}$${(abs / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`;
    if (abs >= 1e4) return `${sign}$${Math.round(abs / 1e3).toLocaleString('es-CO')}K`;
    return money(v);
  };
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
  const STATUS_BADGE: Record<Status, string> = {
    good: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400',
    warn: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400',
    bad: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400',
    info: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400',
  };
  const SECCION_COLOR: Record<Seccion, string> = { vivienda: '#3b82f6', obligaciones: '#8b5cf6', tarjetas: '#f59e0b' };
  const SECCION_LABEL: Record<Seccion, string> = { vivienda: 'Vivienda', obligaciones: 'Obligaciones', tarjetas: 'Tarjetas' };
  const SECCIONES: Seccion[] = ['vivienda', 'obligaciones', 'tarjetas'];

  // Anillo de progreso: fill de 0 a 100 %, con el texto en el centro
  const R = 30;
  const CIRC = 2 * Math.PI * R;
  const ring = (fill: number, color: string, label: string) => {
    const d = (Math.min(100, Math.max(0, fill)) / 100) * CIRC;
    return (
      <svg width="64" height="64" viewBox="0 0 74 74" className="text-slate-900 dark:text-white flex-shrink-0">
        <circle cx="37" cy="37" r={R} fill="none" strokeWidth="9" className="stroke-slate-200 dark:stroke-slate-700" />
        {d > 0 && (
          <circle cx="37" cy="37" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${d} ${CIRC}`} transform="rotate(-90 37 37)" />
        )}
        <text x="37" y="42" textAnchor="middle" fontSize={label.length > 5 ? 12 : 14} fontWeight="800" fill="currentColor">{label}</text>
      </svg>
    );
  };

  // ----- Presupuesto: anillo de tres segmentos y cumplimiento de cada meta del método -----
  const p = a.presupuesto;
  const escala = Math.max(a.ingresoBase, p.total) || 1; // Si se supera el ingreso, el anillo se llena completo
  let offset = 0;
  const ringPresupuesto = (
    <svg width="88" height="88" viewBox="0 0 74 74" className="text-slate-900 dark:text-white flex-shrink-0">
      <circle cx="37" cy="37" r={R} fill="none" strokeWidth="9" className="stroke-slate-200 dark:stroke-slate-700" />
      {SECCIONES.map(k => {
        const len = (p.secciones[k].monto / escala) * CIRC;
        const el = len > 0 ? (
          <circle key={k} cx="37" cy="37" r={R} fill="none" stroke={SECCION_COLOR[k]} strokeWidth="9"
            strokeDasharray={`${len} ${CIRC}`} strokeDashoffset={-offset} transform="rotate(-90 37 37)" />
        ) : null;
        offset += len;
        return el;
      })}
      <text x="37" y="38" textAnchor="middle" fontSize="14" fontWeight="800" fill="currentColor">{sinBase ? '—' : pctLabel(p.pct)}</text>
      <text x="37" y="48" textAnchor="middle" fontSize="6.5" className="fill-slate-500 dark:fill-slate-400">del ingreso</text>
    </svg>
  );
  const PRES_BADGE: Record<Status, string> = { good: 'Cumple el método', warn: 'Cerca del límite', bad: 'Excede el método', info: 'Sin ingreso base' };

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

  // ----- Detalle desplegable -----
  type Panel = 'ritmo' | 'ahorro' | 'deudas' | 'suscripciones';
  const toggle = (k: Panel) => setOpen(open === k ? null : k);
  const kpi = (label: string, value: string, color = 'text-slate-900 dark:text-white') => (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 min-w-0">
      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xs font-bold font-mono truncate ${color}`}>{value}</p>
    </div>
  );
  const nota = (t: string) => <p className="text-[10px] text-slate-500 dark:text-slate-400">{t}</p>;

  // Ritmo: ingresos y gastos acumulados día a día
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
  const mes = MESES_CORTOS[new Date(now.getFullYear(), now.getMonth() - (month === 'actual' ? 0 : 1), 1).getMonth()];
  const chartRitmo = (
    <svg viewBox="0 0 300 110" width="100%" height="110" className="overflow-visible">
      {lineas(300, 96, 2.5, a.diasMes)}
      <text x="0" y="110" fontSize="9" className="fill-slate-500 dark:fill-slate-400">1 {mes}</text>
      <text x="300" y="110" fontSize="9" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">{a.diasMes} {mes}</text>
    </svg>
  );
  const leyendaRitmo = (
    <div className="flex gap-3 text-[10px] font-semibold">
      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-500" />Ingresos</span>
      <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="w-2.5 h-0.5 bg-rose-600" />Gastos</span>
    </div>
  );

  // Ahorro: batería que se llena hasta la meta del método
  const h = a.ahorro;
  const carga = h.meta > 0 ? Math.min(100, Math.max(0, (h.pct / h.meta) * 100)) : 0;
  const bateria = (
    <div className="w-full h-16 flex flex-col items-center justify-end gap-1.5">
      <p className={`text-sm font-extrabold leading-none ${STATUS_TEXT[h.status]}`}>{sinBase ? '—' : pctLabel(h.pct)}</p>
      <svg width="76" height="40" viewBox="0 0 76 40" className="flex-shrink-0">
        <rect x="2" y="2" width="64" height="36" rx="8" fill="none" strokeWidth="3.5" className="stroke-slate-300 dark:stroke-slate-600" />
        <rect x="68" y="13" width="6" height="14" rx="2" className="fill-slate-300 dark:fill-slate-600" />
        {carga > 0 && <rect x="7" y="7" width={(54 * carga) / 100} height="26" rx="4" fill={STATUS_COLOR[h.status]} />}
      </svg>
    </div>
  );

  // Suscripciones: velocímetro con zonas sana, moderada y alta
  const s = a.suscripciones;
  const gMax = s.moderado * 1.5 || 1;
  const polar = (v: number, rad: number) => {
    const ang = Math.PI * (1 - Math.min(1, Math.max(0, v / gMax)));
    return [48 + rad * Math.cos(ang), 46 - rad * Math.sin(ang)];
  };
  const arco = (v1: number, v2: number) => {
    const [x1, y1] = polar(v1, 36);
    const [x2, y2] = polar(v2, 36);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A 36 36 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const [nx, ny] = polar(sinBase ? 0 : s.pct, 28);
  const velocimetro = (
    <svg width="96" height="64" viewBox="0 0 96 64" className="text-slate-900 dark:text-white flex-shrink-0">
      <path d={arco(0, s.sano)} fill="none" stroke="#10b981" strokeWidth="9" />
      <path d={arco(s.sano, s.moderado)} fill="none" stroke="#f59e0b" strokeWidth="9" />
      <path d={arco(s.moderado, gMax)} fill="none" stroke="#e11d48" strokeWidth="9" />
      {!sinBase && <line x1="48" y1="46" x2={nx} y2={ny} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />}
      <circle cx="48" cy="46" r="4" fill="currentColor" />
      <text x="48" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor">{sinBase ? '—' : pctLabel(s.pct)}</text>
    </svg>
  );
  const SUBS_TEXT: Record<Status, string> = { good: 'Sano', warn: 'Moderado', bad: 'Alto', info: 'Sin ingreso base' };

  const detalle: Record<Panel, () => React.ReactNode> = {
    ritmo: () => (
      <div className="space-y-2">
        {leyendaRitmo}
        {chartRitmo}
        <div className="grid grid-cols-2 gap-1.5">
          {kpi('Ingresado', money(r.ingresos), 'text-emerald-600 dark:text-emerald-400')}
          {kpi('Gastado', money(r.gastos), 'text-rose-600 dark:text-rose-400')}
          {kpi('Promedio por día', money(r.promedioDiario))}
          {r.proyeccion != null
            ? kpi('Proyección al cierre', money(r.proyeccion), STATUS_TEXT[r.ingresos > 0 && r.proyeccion > r.ingresos ? 'bad' : 'info'])
            : kpi('Balance', money(r.ingresos - r.gastos), STATUS_TEXT[r.ingresos - r.gastos >= 0 ? 'good' : 'bad'])}
        </div>
        {nota('Compras con tarjeta por su valor total; sin pagos a tarjetas ni transferencias.')}
      </div>
    ),
    ahorro: () => (
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          {kpi('Neto', money(h.neto), STATUS_TEXT[h.neto >= 0 ? 'good' : 'bad'])}
          {kpi(`Meta ${h.meta}%`, money((a.ingresoBase * h.meta) / 100))}
        </div>
        {h.cuentas.map((c, i) => (
          <div key={i} className="flex justify-between gap-2 text-xs">
            <span className="text-slate-700 dark:text-slate-200 truncate">{c.name}</span>
            <span className={`font-mono font-semibold flex-shrink-0 ${STATUS_TEXT[c.neto >= 0 ? 'good' : 'bad']}`}>{c.neto > 0 ? '+' : ''}{money(c.neto)}</span>
          </div>
        ))}
        {nota('Movimientos hacia y desde las cuentas del portafolio.')}
      </div>
    ),
    deudas: () => (
      <div className="space-y-2.5">
        {a.deudas.obligaciones.length === 0 ? nota('No hay obligaciones registradas.') : a.deudas.obligaciones.map((o, i) => (
          <div key={i} className="flex gap-2.5">
            {o.pagada
              ? <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              : <Clock className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />}
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 dark:text-white truncate">{o.name}</span>
                <span className={`font-semibold flex-shrink-0 ${STATUS_TEXT[o.pagada ? 'good' : 'warn']}`}>{o.pagada ? 'Pagada' : 'Pendiente'}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {o.cuotasRestantes === 0
                  ? 'Sin saldo pendiente'
                  : <>Saldo <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{money(o.saldo)}</span>
                    {o.cuotasRestantes != null && <> · {o.cuotasRestantes} {o.cuotasRestantes === 1 ? 'cuota' : 'cuotas'} · termina <span className="font-semibold text-slate-700 dark:text-slate-200">{o.fin}</span></>}</>}
              </p>
            </div>
          </div>
        ))}
        {nota('Pagada: tiene un pago registrado este mes. La fecha de fin se proyecta con la cuota mensual.')}
      </div>
    ),
    suscripciones: () => (
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-semibold pb-1">
          <span className="text-emerald-600 dark:text-emerald-400">Sano ≤{pts(s.sano)}%</span>
          <span className="text-amber-600 dark:text-amber-400">Moderado ≤{pts(s.moderado)}%</span>
          <span className="text-rose-600 dark:text-rose-400">Alto &gt;{pts(s.moderado)}%</span>
        </div>
        {s.items.length === 0 ? nota('No hay suscripciones registradas.') : s.items.map((it, i) => (
          <div key={i} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="text-slate-700 dark:text-slate-200 truncate">{it.name}</span>
              {it.anual && <span className="px-1.5 rounded-md text-[9px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex-shrink-0">anual</span>}
            </span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-100 flex-shrink-0">{money(it.mensual)}/mes</span>
          </div>
        ))}
        {nota('Rangos según la meta de gustos del método. Ya incluidas en Tarjetas: solo informativo.')}
      </div>
    ),
  };

  const panelBox = (k: Panel) => (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3">
      {detalle[k]()}
    </div>
  );

  // Mosaicos
  const tiles: { k: Panel; title: string; visual: React.ReactNode; sub: string }[] = [
    {
      k: 'ritmo', title: 'Ritmo',
      visual: (
        <div className="w-full h-16 flex flex-col justify-end gap-1.5 px-1">
          <p className={`text-sm font-extrabold leading-none text-center ${STATUS_TEXT[r.status]}`}>{r.ingresos > 0 ? pctLabel(r.pct) : '—'}</p>
          <svg viewBox="0 0 120 40" width="100%" height="40" preserveAspectRatio="none" className="overflow-visible">{lineas(120, 40, 3, a.diasTranscurridos)}</svg>
        </div>
      ),
      sub: r.ingresos > 0 ? `${short(r.gastos)} de ${short(r.ingresos)} ingresados` : `${short(r.gastos)} gastado · sin ingresos`,
    },
    { k: 'ahorro', title: 'Ahorro', visual: bateria, sub: `Neto ${short(h.neto)} · meta ${h.meta}%` },
    {
      k: 'deudas', title: 'Deudas',
      visual: ring(a.deudas.pct, STATUS_COLOR[a.deudas.status], a.deudas.total > 0 ? pctLabel(a.deudas.pct) : '—'),
      sub: a.deudas.total > 0 ? `${a.deudas.pagadas} de ${a.deudas.total} ${a.deudas.total === 1 ? 'pagada' : 'pagadas'}` : 'Sin obligaciones',
    },
    { k: 'suscripciones', title: 'Suscripciones', visual: velocimetro, sub: `${short(s.mensual)}/mes · ${SUBS_TEXT[s.status]}` },
  ];
  const tileBtn = (t: typeof tiles[number]) => (
    <button
      key={t.k}
      type="button"
      onClick={() => toggle(t.k)}
      aria-expanded={open === t.k}
      className={`rounded-2xl border p-2.5 flex flex-col items-center text-center transition-colors ${
        open === t.k
          ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
          : 'border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
      }`}
    >
      {t.visual}
      <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">{t.title}</p>
      <p className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">{t.sub}</p>
    </button>
  );

  const slideFinanzas = (
    <>
      {monthSwitch}

      {/* Presupuesto: cuánto pesa cada sección en el ingreso y si cumple el método */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
            <Home className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Presupuesto
          </p>
          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${STATUS_BADGE[p.status]}`}>{PRES_BADGE[p.status]}</span>
        </div>
        <div className="flex items-center gap-2.5">
          {ringPresupuesto}
          <div className="flex-1 min-w-0 space-y-1 text-xs">
            {SECCIONES.map(k => (
              <div key={k} className="flex justify-between gap-2">
                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: SECCION_COLOR[k] }} />
                  <span className="truncate">{SECCION_LABEL[k]}</span>
                </span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-100 flex-shrink-0">{sinBase ? '—' : pctLabel(p.secciones[k].pct)}</span>
              </div>
            ))}
            <div className="flex justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Libre</span>
              <span className={`font-mono font-bold flex-shrink-0 ${STATUS_TEXT[p.libre >= 0 ? 'good' : 'bad']}`}>{money(p.libre)}</span>
            </div>
          </div>
        </div>
        {/* Cumplimiento de cada meta del método */}
        <div className="space-y-2.5">
          {p.grupos.map(g => {
            const dif = g.pct - g.meta;
            return (
              <div key={g.label}>
                <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                  <span className="min-w-0 truncate">
                    <span className="font-bold text-slate-800 dark:text-white">{g.label}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400"> · {g.secciones.map(k => SECCION_LABEL[k]).join(' + ')}</span>
                  </span>
                  <span className="font-mono font-bold flex-shrink-0">
                    <span className={STATUS_TEXT[g.status]}>{sinBase ? '—' : pctLabel(g.pct)}</span>
                    <span className="text-slate-400 dark:text-slate-500 font-semibold"> / {g.meta}%</span>
                  </span>
                </div>
                {metaBar(sinBase ? 0 : g.pct, g.meta, STATUS_COLOR[g.status])}
                {!sinBase && (
                  <p className={`mt-1 text-[10px] font-semibold ${STATUS_TEXT[g.status]}`}>
                    {dif > 0 ? `Excede ${pts(dif)} pts del ingreso` : `Cumple · margen de ${pts(-dif)} pts`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Ritmo, ahorro, deudas y suscripciones */}
      <div className="grid grid-cols-2 gap-2">{tiles.slice(0, 2).map(tileBtn)}</div>
      {(open === 'ritmo' || open === 'ahorro') && panelBox(open)}
      <div className="grid grid-cols-2 gap-2">{tiles.slice(2).map(tileBtn)}</div>
      {(open === 'deudas' || open === 'suscripciones') && panelBox(open)}

      {!open && (
        <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
          Toca un gráfico para ver el detalle <ChevronDown className="w-3 h-3" />
        </p>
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

  return (
    <div>
      {/* Título de la tarjeta visible */}
      <div className="px-4 pt-3 flex items-center justify-between gap-2 min-h-[30px]">
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate">
          {SLIDES[active]}{active === 0 && ` · Método ${analysis.metodo.label}`}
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
