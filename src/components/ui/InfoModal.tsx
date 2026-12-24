import React from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb } from 'lucide-react';

interface InfoModalProps {
  isOpen: boolean;
  title: string | null;
  onClose: () => void;
}

/** Contenido de ayuda de una sección: idea principal, cómo funciona y un consejo opcional. */
interface InfoContent {
  resumen: string;
  puntos: string[];
  consejo?: string;
}

/** Textos de ayuda por sección (clave = título que se pasa al modal). */
const INFO_CONTENT: Record<string, InfoContent> = {
  'Cuentas': {
    resumen: 'Los lugares donde tienes tu dinero disponible.',
    puntos: [
      'Crea una cuenta por cada lugar donde guardas dinero: efectivo, banco o billetera digital.',
      'El saldo cambia solo con los movimientos que registras.',
      'Con el lápiz cambias el nombre, corriges el saldo o eliminas una cuenta.',
    ],
  },
  'Movimientos': {
    resumen: 'Todo el dinero que entra y sale, del más reciente al más antiguo.',
    puntos: [
      'Toca + y elige Gasto, Ingreso o Transferencia.',
      'Gasto: sale de una cuenta o es una compra con tarjeta. Para pagar una tarjeta o abonar a una deuda, elígela como destino.',
      'Ingreso: entra a una cuenta o al portafolio. Puede venir del cobro de una deuda a favor.',
      'Transferencia: pasa dinero entre tus cuentas o al portafolio.',
      'Filtra la lista por tiempo, categoría, tarjeta o ingresos.',
    ],
    consejo: 'Con "Dictar movimiento" lo dices en voz alta y se llena solo. Si editas o eliminas uno, el saldo se ajusta solo.',
  },
  'Deudas': {
    resumen: 'Lo que debes y lo que te deben.',
    puntos: [
      'Debo: dinero que tienes que pagar. Me deben: dinero que te tienen que pagar.',
      'Para abonar, registra un gasto con la deuda como destino.',
      'Para cobrar, registra un ingreso con la deuda como origen.',
      'El monto baja solo con cada abono o cobro.',
    ],
    consejo: 'La cuota fija de una deuda va en Presupuesto → Obligaciones.',
  },
  'Presupuesto': {
    resumen: 'Lo que tienes que pagar cada mes, para conocerlo y controlarlo.',
    puntos: [
      'El total suma Vivienda, Obligaciones y el pago del mes de tus tarjetas.',
      'Toca Vivienda, Obligaciones o Tarjetas para ver o cambiar sus pagos.',
      'Mitad de Mes y Fin de Mes te dicen cuánto separar de cada quincena, según el día de pago.',
    ],
    consejo: 'Aquí no se registran movimientos: cuando pagues, regístralo en Movimientos.',
  },
  'Vivienda': {
    resumen: 'Los gastos fijos de tu casa: arriendo, administración y servicios.',
    puntos: [
      'Agrega cada gasto con su valor y su día de pago.',
      'Suma al presupuesto del mes y a "Necesidades y gastos fijos" (50%) del análisis.',
      'Si compartes gastos, marca cuáles son compartidos y ves cuánto le toca a cada persona.',
    ],
    consejo: 'Registra el pago con el mismo nombre para que el análisis lo reconozca.',
  },
  'Obligaciones': {
    resumen: 'Las cuotas fijas de cada mes: créditos, préstamos, seguros o colegio.',
    puntos: [
      'Agrega cada cuota con su valor y su día de pago.',
      'Suma al presupuesto del mes y a "Necesidades y gastos fijos" (50%) del análisis.',
      'Si compartes gastos, marca cuáles son compartidos y ves cuánto le toca a cada persona.',
    ],
    consejo: 'El saldo total de un crédito se lleva en Deudas. Registra el pago con el mismo nombre, o abona a una deuda que se llame igual, para que el análisis lo reconozca.',
  },
  'Tarjetas': {
    resumen: 'El estado de tus tarjetas de crédito.',
    puntos: [
      'Pago del Mes: las cuotas del mes más las compras de contado. Deuda Total: todo lo que debes.',
      'Una compra se registra como gasto con la tarjeta como origen, y puedes elegir las cuotas.',
      'Un pago se registra como gasto con la tarjeta como destino.',
      'Con la tijera haces el corte: las compras siguientes pasan al próximo pago. Al pagar el mínimo, el corte se cierra solo.',
    ],
  },
  'Portafolio': {
    resumen: 'Tus ahorros e inversiones.',
    puntos: [
      'Crea un activo por cada ahorro o inversión, en pesos o en dólares.',
      'Elige su tipo: Ahorro, Inversión o Fondo de emergencia. El análisis usa el tipo para revisar tu fondo de emergencia y tus inversiones.',
      'Para llevar dinero aquí, haz una transferencia desde una cuenta. Para sacarlo, una transferencia hacia una cuenta.',
      'Los rendimientos se registran como ingreso con destino al activo.',
      'En los activos en dólares, "Actualizar" trae la tasa de cambio (TRM) del día.',
    ],
  },
  'Análisis': {
    resumen: 'Cómo te fue en el mes actual o en el anterior, según lo que registraste.',
    puntos: [
      'Presupuesto (50/30/20): de tus ingresos del mes, necesidades y gastos fijos hasta el 50%, gastos variables hasta el 30% y ahorro al menos el 20%.',
      'Ritmo: tus ingresos frente a tus gastos, día a día.',
      'Ahorro: lo que quedó en el portafolio. La batería se llena al llegar al 20% de tus ingresos.',
      'Deudas: qué deudas abonaste en el mes y cuándo terminarías de pagarlas a ese ritmo.',
      'Desliza a los lados para ver los gastos del mes por categoría y la proporción del portafolio.',
    ],
    consejo: 'Los pagos a tarjetas y las transferencias no cuentan como gasto, porque la compra ya se contó.',
  },
};

export const InfoModal: React.FC<InfoModalProps> = ({ isOpen, title, onClose }) => {
  if (!isOpen || !title) return null;
  const info = INFO_CONTENT[title];

  // Se monta en <body> para quedar por encima de la barra inferior de navegación
  return createPortal(
    // Fondo oscuro: tocar fuera del recuadro también cierra la ayuda
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn modal-backdrop-scroll"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-sm w-full max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl ventana animate-scaleUp modal-card-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Contenido desplazable: el botón "Entendido" queda siempre visible abajo */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 pb-4 space-y-4">
        {/* Encabezado: ícono + título + idea principal */}
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xl font-black border border-blue-200 dark:border-blue-800/60">
            ?
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-3">{title}</h3>
          {info && (
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-snug">{info.resumen}</p>
          )}
        </div>

        {/* Cómo funciona: lista numerada corta */}
        {info && info.puntos.length > 0 && (
          <ul className="space-y-2.5">
            {info.puntos.map((punto, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-6 h-6 flex-shrink-0 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                  {i + 1}
                </span>
                <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug pt-0.5">{punto}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Consejo opcional resaltado */}
        {info?.consejo && (
          <div className="flex items-start gap-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3">
            <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 dark:text-amber-200 leading-snug">{info.consejo}</p>
          </div>
        )}

        </div>

        <div className="px-6 pb-6 pt-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-2xl transition-all shadow-sm"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  , document.body);
};

export const InfoButton: React.FC<{ onClick: (e?: React.MouseEvent) => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick(e);
    }}
    className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-xs flex-shrink-0"
    title="Más información"
  >
    ?
  </button>
);
