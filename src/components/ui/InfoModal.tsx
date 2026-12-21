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
  'Billetera': {
    resumen: 'Tus cuentas: el dinero que tienes disponible.',
    puntos: [
      'Crea una cuenta por cada lugar donde guardas dinero: efectivo, banco o app.',
      'El saldo cambia solo con lo que anotas en Registro.',
    ],
  },
  'Registro': {
    resumen: 'Aquí anotas todo el dinero que entra y sale.',
    puntos: [
      'Gasto: dinero que sale de una cuenta, o una compra con tarjeta.',
      'Ingreso: dinero que entra a una cuenta.',
      'Transferencia: dinero que pasas de una cuenta a otra.',
      'Para pagar una tarjeta o una deuda, registra un gasto y elígela como destino.',
    ],
    consejo: 'Si editas o eliminas un registro, el saldo de la cuenta se ajusta solo.',
  },
  'Deudas': {
    resumen: 'Lo que debes y lo que te deben.',
    puntos: [
      'Debo: dinero que tienes que pagar.',
      'Me deben: dinero que te tienen que pagar.',
      'El monto baja cuando anotas un pago o un cobro en Registro.',
    ],
    consejo: 'La cuota que pagas cada mes va en Presupuesto → Obligaciones.',
  },
  'Presupuesto': {
    resumen: 'Lo que tienes que pagar cada mes.',
    puntos: [
      'Toca Vivienda, Obligaciones o Tarjetas para ver o cambiar sus pagos.',
      'Mitad de Mes y Fin de Mes te dicen cuánto separar de cada quincena.',
      'Las suscripciones están aparte (botón de abajo) y no suman al total.',
    ],
  },
  'Vivienda': {
    resumen: 'Los gastos fijos de tu casa: arriendo, administración y servicios.',
    puntos: [
      'Cada gasto suma a tu presupuesto del mes.',
      'Si compartes gastos con otras personas, ves cuánto le toca a cada una.',
    ],
  },
  'Obligaciones': {
    resumen: 'Las cuotas fijas que pagas cada mes: créditos, préstamos, seguros o colegio.',
    puntos: [
      'Cada cuota suma a tu presupuesto del mes.',
      'Si compartes gastos con otras personas, ves cuánto le toca a cada una.',
    ],
    consejo: 'El total que aún debes se lleva en Movimientos → Deudas.',
  },
  'Tarjetas': {
    resumen: 'El estado de tus tarjetas de crédito.',
    puntos: [
      'Pago del Mes: lo que pagas este mes. Deuda Total: todo lo que debes.',
      'Las compras y los pagos de la tarjeta se anotan en Registro.',
      'Con la tijera haces el corte cuando llega tu fecha de corte.',
    ],
  },
  'Suscripciones': {
    resumen: 'Tus pagos que se repiten: plataformas, apps o membresías.',
    puntos: [
      'Sirve para ver cuánto pagas por ellas al mes.',
      'No suman al presupuesto porque normalmente se pagan con tarjeta.',
    ],
  },
  'Portafolio': {
    resumen: 'Tus ahorros e inversiones.',
    puntos: [
      'Crea uno por cada ahorro o inversión.',
      'Para llevar dinero aquí, haz una transferencia en Registro.',
    ],
  },
  'Análisis de finanzas': {
    resumen: 'Cómo te fue en el mes, según lo que registraste.',
    puntos: [
      'Presupuesto: en qué se fue tu dinero.',
      'Ritmo: si gastas más de lo que te entra.',
      'Ahorro: cuánto guardaste. La meta es el 20% de tu ingreso.',
      'Deudas: cuánto abonaste y cuándo terminarías de pagar.',
      'Suscripciones: qué parte de tu ingreso se va en ellas. Verde es sano.',
    ],
    consejo: 'Toca un cuadro para ver su detalle. Desliza para ver tus gastos por categoría y tu portafolio.',
  },
  'Ajustes': {
    resumen: 'Aquí configuras la app a tu gusto.',
    puntos: [
      'Perfil: tu ingreso, cómo repartir gastos compartidos y el recordatorio diario.',
      'Modo visual, tema de colores y moneda.',
      'Respaldo: guarda una copia de tus datos para no perderlos.',
    ],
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
