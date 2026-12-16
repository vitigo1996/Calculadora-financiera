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
  'Presupuesto': {
    resumen: 'Lo que debes pagar cada mes.',
    puntos: [
      'Mitad de Mes: pagos que vencen del 16 al último día; se cubren con la quincena del 15.',
      'Fin de Mes: pagos que vencen del 1 al 15; se cubren con la quincena de fin de mes.',
      'Toca Vivienda, Obligaciones o Tarjetas para ver y editar cada gasto.',
      'Las suscripciones se muestran aparte y no suman al total.',
    ],
  },
  'Ajustes': {
    resumen: 'Configura cómo funciona y se ve la app.',
    puntos: [
      'Modo visual y ocultar saldos solo cambian cómo se ve.',
      'Ingresos y método de reparto definen cuánto aportas a los gastos compartidos.',
      'Método de análisis: cómo se evalúan tus finanzas en Análisis; en Personalizado los tres porcentajes deben sumar 100.',
      'Exporta un respaldo con frecuencia; Restablecer borra todos tus datos.',
    ],
  },
  'Billetera': {
    resumen: 'Tus cuentas: donde tienes el dinero.',
    puntos: [
      'Crea una por cada lugar: efectivo, banco o app.',
      'Puede estar en pesos (COP) o dólares (USD).',
      'El saldo sube o baja con lo que anotes en Registro.',
    ],
  },
  'Registro': {
    resumen: 'Anota aquí todos tus movimientos, incluidas las compras con tarjeta.',
    puntos: [
      'Gasto: sale dinero de una cuenta. Si eliges una tarjeta como origen, queda como compra en esa tarjeta y eliges las cuotas.',
      'Ingreso: entra dinero a una cuenta.',
      'Transferencia: pasa dinero entre cuentas o al portafolio.',
      'Para pagar una tarjeta o deuda, registra un gasto desde una billetera y elígela como destino.',
      'La categoría se detecta sola al escribir el concepto y aprende de tus registros; toca el ícono junto al concepto para cambiarla.',
    ],
    consejo: 'Si eliminas un registro, el dinero vuelve a como estaba.',
  },
  'Deudas': {
    resumen: 'El total de lo que debes y de lo que te deben. Es solo de control: no suma al presupuesto.',
    puntos: [
      'Por pagar: el saldo total de cada deuda (crédito, préstamo, cuenta pendiente).',
      'Por cobrar: dinero que te deben.',
      'El saldo baja con los pagos o cobros que anotes en Registro.',
      'La cuota que pagas cada mes de esa deuda va en Presupuesto → Obligaciones.',
    ],
    consejo: 'Deudas = cuánto debes en total. Obligaciones = cuánto pagas de eso cada mes.',
  },
  'Tarjetas': {
    resumen: 'El estado de tus tarjetas de crédito.',
    puntos: [
      'Las compras se registran en Movimientos → Registro, eligiendo la tarjeta como origen.',
      'Al presupuesto mensual solo va la cuota del mes, no el total.',
      'La deuda y las cuotas avanzan cuando pagas la tarjeta desde Registro.',
    ],
    consejo: 'Usa el botón de tijera para hacer el corte de facturación.',
  },
  'Vivienda': {
    resumen: 'Los gastos fijos de tu casa.',
    puntos: [
      'Arriendo o hipoteca, administración y servicios.',
      'Suma al presupuesto mensual.',
    ],
  },
  'Obligaciones': {
    resumen: 'Las cuotas que pagas cada mes. Sí suman al presupuesto.',
    puntos: [
      'Registra aquí la cuota mensual de cada deuda (crédito, préstamo, libranza).',
      'También otras cuotas fijas: colegio, seguros, mensualidades.',
      'El saldo total de esa deuda se controla en Movimientos → Deudas.',
    ],
    consejo: 'Obligaciones = la cuota del mes. Deudas = el total que aún debes.',
  },
  'Suscripciones': {
    resumen: 'Tus pagos recurrentes: plataformas, apps, membresías.',
    puntos: [
      'Sirve para verlos juntos y saber cuánto suman.',
      'No suma al presupuesto: normalmente se pagan con tarjeta y ya cuentan en Tarjetas.',
    ],
    consejo: 'Si no la pagas con tarjeta, regístrala en Obligaciones.',
  },
  'Portafolio': {
    resumen: 'Tus ahorros e inversiones.',
    puntos: [
      'Crea un activo por cada ahorro o inversión.',
      'Puede estar en pesos o dólares.',
      'Para mover dinero aquí, usa una transferencia en Registro.',
    ],
  },
  'Análisis': {
    resumen: 'Te muestra cómo se comportan tus finanzas en el mes, con base en lo que guardas en Registro. Puedes cambiar entre el mes actual y el anterior.',
    puntos: [
      'Finanzas: una fila de gráficos medidos con tu ingreso de Ajustes y el método de análisis elegido. Toca uno para abrir su análisis.',
      'Presupuesto: cuánto pesa cada sección en tu ingreso y si cumple el método. Vivienda y obligaciones son necesidades; tarjetas, gustos.',
      'Ritmo: lo gastado frente a lo ingresado en el mes; compras con tarjeta por su valor total, sin pagos a tarjetas ni transferencias.',
      'Ahorro: la batería se llena al llegar a la meta del método con lo que entra y sale del portafolio.',
      'Deudas: cada deuda por pagar queda con check si tiene un gasto registrado con destino a ella este mes; se proyecta cuándo termina según tus abonos.',
      'Suscripciones: velocímetro de salud según la meta de gustos del método; ya están incluidas en Tarjetas.',
      'Gastos del mes: las categorías en las que más gastas.',
      'Portafolio: cómo se reparten tus ahorros e inversiones.',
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
        className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-sm w-full max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl animate-scaleUp modal-card-scroll"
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
