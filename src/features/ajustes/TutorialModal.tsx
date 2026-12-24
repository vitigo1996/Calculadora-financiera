// =============================================================
// Tutorial paso a paso: cada paso muestra una captura con datos
// ficticios (public/tutorial) y la zona explicada resaltada.
// =============================================================
import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

type Seccion = 'Inicio' | 'Movimientos' | 'Presupuesto' | 'Análisis' | 'Menú';

interface Paso {
  img: string;
  seccion: Seccion;
  titulo: string;
  texto: string;
}

const PASOS: Paso[] = [
  { img: '01-inicio', seccion: 'Inicio', titulo: 'Bienvenido', texto: 'Arriba ves el saldo de cada cuenta. Debajo, la gráfica de tu saldo total, tus últimos movimientos, los accesos a Cuentas, Deudas, Presupuesto y Portafolio, y el análisis del mes.' },
  { img: '02-cuentas', seccion: 'Inicio', titulo: 'Cuentas', texto: 'Crea una cuenta por cada lugar donde tienes dinero: efectivo, banco o app. El saldo cambia solo con lo que registras.' },
  { img: '03-registrar', seccion: 'Movimientos', titulo: 'Registrar', texto: 'Toca + y elige Gasto, Ingreso o Transferencia. Escribe el concepto y el monto, y elige la cuenta. La categoría se sugiere sola.' },
  { img: '04-dictar', seccion: 'Movimientos', titulo: 'Dictar', texto: 'Con Dictar movimiento lo dices en voz alta y los datos se llenan solos.' },
  { img: '05-movimientos', seccion: 'Movimientos', titulo: 'Lista de movimientos', texto: 'Toca Movimientos en el inicio para verlos todos. Fíltralos por tiempo, categoría, tarjeta o ingresos. Si editas o eliminas uno, el saldo se ajusta solo.' },
  { img: '06-deudas', seccion: 'Movimientos', titulo: 'Deudas', texto: 'Anota lo que debes (Debo) y lo que te deben (Me deben). Para abonar, registra un gasto con la deuda como destino.' },
  { img: '07-presupuesto', seccion: 'Presupuesto', titulo: 'Presupuesto', texto: 'Lo que pagas cada mes: Vivienda, Obligaciones y Tarjetas. Mitad y Fin de Mes te dicen cuánto separar de cada quincena. Aquí no se registran pagos.' },
  { img: '08-vivienda', seccion: 'Presupuesto', titulo: 'Vivienda y Obligaciones', texto: 'Agrega cada gasto con su valor y su día de pago. Cuando pagues, regístralo en Movimientos con el mismo nombre para que el análisis lo dé por pagado.' },
  { img: '09-tarjetas', seccion: 'Presupuesto', titulo: 'Tarjetas', texto: 'Ves el pago del mes, la deuda total y el cupo. Una compra es un gasto con la tarjeta como origen; un pago, un gasto con la tarjeta como destino.' },
  { img: '10-portafolio', seccion: 'Presupuesto', titulo: 'Portafolio', texto: 'Tus activos de tipo Ahorro, Inversión o Fondo de emergencia. Lleva o saca dinero con una transferencia.' },
  { img: '11-analisis', seccion: 'Análisis', titulo: 'Análisis del mes', texto: 'Elige el mes actual o el anterior y toca Presupuesto, Ritmo, Ahorro o Deudas. Cada uno trae una explicación: ✅ bien, ⚠️ cuidado, 🔴 mal, 💡 consejo, y las cifras en verde, ámbar o rojo.' },
  { img: '12-deslizar', seccion: 'Análisis', titulo: 'Desliza a los lados', texto: 'Verás tus gastos del mes por categoría con consejos, y tu portafolio: dinero disponible, fondo de emergencia e inversiones.' },
  { img: '13-perfil', seccion: 'Menú', titulo: 'Perfil', texto: 'Abre ☰ → Perfil y escribe tu ingreso mensual: es la base del análisis. Si compartes gastos, elige el método de reparto.' },
  { img: '14-apariencia', seccion: 'Menú', titulo: 'Apariencia', texto: 'En ☰ cambias el modo claro u oscuro, el tema de colores y la moneda, y puedes ocultar los saldos.' },
  { img: '15-respaldo', seccion: 'Menú', titulo: 'Respaldo', texto: 'Tus datos solo están en este teléfono. Exporta un respaldo de vez en cuando para no perderlos.' },
];

const SECCIONES: Seccion[] = ['Inicio', 'Movimientos', 'Presupuesto', 'Análisis', 'Menú'];

export const TutorialModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [i, setI] = useState(0);
  if (!isOpen) return null;

  const paso = PASOS[i];
  const ultimo = i === PASOS.length - 1;
  const cerrar = () => { setI(0); onClose(); };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll">
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-4 max-w-sm w-full shadow-2xl ventana animate-scaleUp space-y-3 my-auto modal-card-scroll">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                <GraduationCap className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">Tutorial</h3>
            </div>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar"
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {SECCIONES.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setI(PASOS.findIndex(p => p.seccion === s))}
                className={`flex-auto px-0.5 min-[360px]:px-1 py-1.5 rounded-lg text-[10px] min-[360px]:text-[11px] whitespace-nowrap font-semibold transition-colors ${
                  paso.seccion === s
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div
            className="mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
            style={{ aspectRatio: '585 / 840', height: 'min(46dvh, 420px)' }}
          >
            <img
              key={paso.img}
              src={`/tutorial/${paso.img}.webp`}
              alt={paso.titulo}
              className="w-full h-full object-cover animate-fadeIn"
            />
          </div>

          <div className="min-h-[5.25rem]">
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">{paso.titulo}</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1">{paso.texto}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setI(i - 1)}
              disabled={i === 0}
              className="flex-1 flex items-center justify-center gap-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-14 text-center tabular-nums">
              {i + 1} de {PASOS.length}
            </span>
            <button
              type="button"
              onClick={() => (ultimo ? cerrar() : setI(i + 1))}
              className="flex-1 flex items-center justify-center gap-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-3 rounded-2xl transition-colors"
            >
              {ultimo ? 'Terminar' : <>Siguiente <ChevronRight className="w-4 h-4" /></>}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
