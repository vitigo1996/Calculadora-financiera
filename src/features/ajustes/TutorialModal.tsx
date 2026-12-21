// =============================================================
// Tutorial paso a paso: cada paso muestra una captura con datos
// ficticios (public/tutorial) y la zona explicada resaltada.
// =============================================================
import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

type Seccion = 'Movimientos' | 'Presupuesto' | 'Análisis' | 'Ajustes';

interface Paso {
  img: string;
  seccion: Seccion;
  titulo: string;
  texto: string;
}

const PASOS: Paso[] = [
  { img: '01-inicio', seccion: 'Movimientos', titulo: 'Bienvenido a Mis Finanzas', texto: 'Te ayuda a saber cuánto dinero tienes, en qué lo gastas y cuánto debes pagar. Muévete con las cuatro pestañas de abajo.' },
  { img: '02-cuentas', seccion: 'Movimientos', titulo: 'Tus cuentas', texto: 'Crea una cuenta por cada lugar donde tienes dinero: efectivo, banco o app. Toca + para agregar una.' },
  { img: '03-registrar', seccion: 'Movimientos', titulo: 'Anota cada movimiento', texto: 'Toca + en Registro. Elige Gasto si sale dinero, Ingreso si entra o Transferencia si lo pasas entre cuentas. Escribe el concepto y el monto.' },
  { img: '04-historial', seccion: 'Movimientos', titulo: 'Tu historial', texto: 'Aquí queda todo lo que anotas, y el saldo de tus cuentas se actualiza solo. Usa los filtros para buscar por categoría o fecha.' },
  { img: '05-deudas', seccion: 'Movimientos', titulo: 'Deudas', texto: 'Anota lo que debes (Debo) y lo que te deben (Me deben). El monto baja cuando registras un pago.' },
  { img: '06-presupuesto', seccion: 'Presupuesto', titulo: 'Presupuesto', texto: 'Lo que tienes que pagar cada mes: vivienda, cuotas y tarjetas. Toca cada uno para agregar o cambiar sus pagos.' },
  { img: '07-quincenas', seccion: 'Presupuesto', titulo: 'Mitad y Fin de Mes', texto: 'Te dice cuánto separar de cada quincena según el día de pago de cada gasto. Toca el ojo para ver el detalle.' },
  { img: '08-vivienda', seccion: 'Presupuesto', titulo: 'Vivienda y Obligaciones', texto: 'Agrega los gastos fijos de tu casa con su valor y su día de pago. Obligaciones funciona igual para créditos y cuotas.' },
  { img: '09-tarjetas', seccion: 'Presupuesto', titulo: 'Tarjetas', texto: 'Ves cuánto pagar este mes, cuánto debes en total y tu cupo disponible. Las compras y los pagos se anotan en Registro.' },
  { img: '10-suscripciones', seccion: 'Presupuesto', titulo: 'Suscripciones', texto: 'Con este botón ves tus pagos que se repiten, como plataformas o apps. No suman al presupuesto.' },
  { img: '11-portafolio', seccion: 'Presupuesto', titulo: 'Portafolio', texto: 'Tus ahorros e inversiones. Para llevar dinero aquí, haz una transferencia en Registro.' },
  { img: '12-analisis', seccion: 'Análisis', titulo: 'Análisis', texto: 'Un resumen del mes con lo que registraste. Toca un cuadro para ver su detalle.' },
  { img: '13-gastos-mes', seccion: 'Análisis', titulo: 'Gastos del mes', texto: 'Desliza para ver en qué gastaste más y cómo se reparte tu portafolio.' },
  { img: '14-ingresos', seccion: 'Ajustes', titulo: 'Tu ingreso', texto: 'En Ajustes → Perfil → Ingresos escribe cuánto ganas al mes. Es la base del análisis.' },
  { img: '15-respaldo', seccion: 'Ajustes', titulo: 'Respaldo', texto: 'Tus datos solo están en este teléfono. Exporta un respaldo de vez en cuando para no perderlos.' },
];

const SECCIONES: Seccion[] = ['Movimientos', 'Presupuesto', 'Análisis', 'Ajustes'];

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

          <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {SECCIONES.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setI(PASOS.findIndex(p => p.seccion === s))}
                className={`flex-auto px-1.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap font-semibold transition-colors ${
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
