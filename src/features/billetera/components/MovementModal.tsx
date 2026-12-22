import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Mic,
  Square,
  Loader2,
  ChevronDown,
  Check
} from 'lucide-react';
import { AppFinanceData, DeudaItem } from '../../../models/finance';
import { AmountCalculatorInput } from '../../../components/ui/AmountCalculatorInput';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { formatCurrency, calculateCardPurchasesTotal, cardLabel } from '../../../services/financeCalculations';
import { predictCategory, CategoryHistoryItem } from '../../../services/categoryPredictor';
import { IconPickerModal, getIconComponent, getIconLabel } from '../../../components/ui/IconPicker';
import { useFinance } from '../../../context/FinanceContext';
import { interpretarMejor, vocabularioDictado, aprenderDeCorreccion, RegistroInterpretado } from '../../../services/registroVoz';
import { cargarAprendizaje, guardarAprendizaje } from '../../../services/aprendizajeDictado';
import { dictar, detenerDictado, cancelarDictado, AvisoDictado } from '../../../services/dictadoService';
import { ModalPortal } from '../../../components/ui/ModalPortal';

interface MovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AppFinanceData;
  deudasPorCobrar: DeudaItem[];
  deudasPorPagar: DeudaItem[];
  onSave: (movement: {
    type: 'expense' | 'income' | 'transfer';
    name: string;
    amount: number;
    moneda?: 'COP' | 'USD'; // Se ignora: el servicio usa la moneda de la cuenta de origen
    sourceAccountId: string;
    destinationType?: 'none' | 'card' | 'account' | 'deuda' | 'portfolio';
    destinationId?: string;
    destinationName?: string;
    icon?: string;
  }) => void;
  setConfirmConfig: (config: {
    isOpen: boolean;
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string | null;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }) => void;
  // Registra una compra con tarjeta de crédito (origen = tarjeta)
  onSaveCardPurchase: (cardId: string, purchase: { concept: string; amount: number; moneda?: 'COP' | 'USD'; icon?: string; installments?: number }) => void;
}

// Tipos de registro: etiqueta, ícono y colores
const TIPOS = {
  expense: { label: 'Gasto', icono: ArrowUpRight, color: 'text-rose-600 dark:text-rose-400', clase: 'bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300' },
  income: { label: 'Ingreso', icono: ArrowDownLeft, color: 'text-emerald-600 dark:text-emerald-400', clase: 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' },
  transfer: { label: 'Transferencia', icono: ArrowLeftRight, color: 'text-blue-600 dark:text-blue-400', clase: 'bg-blue-100 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300' },
} as const;

// Opciones de cuotas para compras con tarjeta (1 = contado)
const INSTALLMENT_OPTIONS = Array.from({ length: 48 }, (_, i) => ({
  value: (i + 1).toString(),
  label: i === 0 ? '1 cuota (contado)' : `${i + 1} cuotas`
}));

export const MovementModal: React.FC<MovementModalProps> = ({
  isOpen,
  onClose,
  data,
  deudasPorCobrar,
  deudasPorPagar,
  onSave,
  setConfirmConfig,
  onSaveCardPurchase
}) => {
  const { hideBalances } = useFinance();
  const [movementType, setMovementType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [movementName, setMovementName] = useState('');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementIcon, setMovementIcon] = useState('otros');
  const [iconLocked, setIconLocked] = useState(false); // true si el usuario eligió la categoría a mano
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  // Historial de conceptos → categorías para que el detector aprenda de tus registros
  const categoryHistory = useMemo<CategoryHistoryItem[]>(() => [
    ...(data.expenseMovements || []).map(m => ({ name: m.name, icon: m.icon })),
    ...(data.creditCards || []).flatMap(c => (c.purchases || []).map(p => ({ name: p.concept, icon: p.icon })))
  ], [data.expenseMovements, data.creditCards]);

  // Categoría por defecto según el tipo de registro
  const fallbackIcon = (kind: 'expense' | 'income' | 'transfer') =>
    kind === 'income' ? 'pago' : kind === 'transfer' ? 'transferencia' : 'otros';

  // Recalcula la categoría automática (no toca una elegida a mano)
  const autoIcon = (name: string, kind: 'expense' | 'income' | 'transfer') => {
    if (iconLocked) return;
    setMovementIcon(predictCategory(name, { kind, history: categoryHistory }) || fallbackIcon(kind));
  };
  const [movementSourceId, setMovementSourceId] = useState(
    data.billeteraItems[0] ? `billetera:${data.billeteraItems[0].id}` : ''
  );
  const [movementExpenseDestId, setMovementExpenseDestId] = useState('none');
  const [movementIncomeOriginId, setMovementIncomeOriginId] = useState('general');
  const [movementIncomeDestId, setMovementIncomeDestId] = useState(
    data.billeteraItems[0] ? `billetera:${data.billeteraItems[0].id}` : ''
  );
  const [movementDestTransferId, setMovementDestTransferId] = useState(
    data.billeteraItems[1] ? `billetera:${data.billeteraItems[1].id}` : ''
  );

  // Cuotas de la compra cuando el origen es una tarjeta de crédito
  const [movementInstallments, setMovementInstallments] = useState('1');

  const defaultWalletSource = data.billeteraItems[0] ? `billetera:${data.billeteraItems[0].id}` : '';
  // Origen tarjeta: solo aplica a gastos
  const isCardSource = movementType === 'expense' && movementSourceId.startsWith('tarjeta:');

  // Cambia el tipo de registro y ajusta las opciones para que sigan siendo válidas
  const cambiarTipo = (tipo: 'expense' | 'income' | 'transfer', nombre = movementName) => {
    setMovementType(tipo);
    if (tipo === 'expense' && movementSourceId.startsWith('portfolio:')) setMovementSourceId(defaultWalletSource);
    if (tipo !== 'expense' && movementSourceId.startsWith('tarjeta:')) setMovementSourceId(defaultWalletSource);
    autoIcon(nombre, tipo);
  };
  const [tipoAbierto, setTipoAbierto] = useState(false);

  // --- Dictado por voz ---
  const [aviso, setAviso] = useState<AvisoDictado | null>(null);
  const [dictado, setDictado] = useState('');
  const [errorDictado, setErrorDictado] = useState('');

  // Lo último que se entendió del dictado, para aprender de las correcciones al guardar
  const [interpretacion, setInterpretacion] = useState<{ frase: string; registro: RegistroInterpretado } | null>(null);

  // Al cerrar el formulario mientras se escucha, se descarta lo dicho
  const grabando = aviso?.fase === 'grabando';
  const grabandoRef = useRef(false);
  grabandoRef.current = grabando;
  useEffect(() => {
    if (!isOpen && grabando) cancelarDictado();
  }, [isOpen, grabando]);
  useEffect(() => () => {
    if (grabandoRef.current) cancelarDictado();
  }, []);

  // Compara lo dictado con lo que se guarda y recuerda las correcciones
  const aprenderCorrecciones = () => {
    if (!interpretacion) return;
    guardarAprendizaje(aprenderDeCorreccion(interpretacion.frase, data, interpretacion.registro, {
      tipo: movementType,
      origen: movementSourceId,
      destinoGasto: movementExpenseDestId,
      origenIngreso: movementIncomeOriginId,
      destinoIngreso: movementIncomeDestId,
      destinoTransferencia: movementDestTransferId
    }, cargarAprendizaje()));
  };

  // Llena el formulario con lo que se entendió del dictado
  const aplicarRegistro = (r: RegistroInterpretado) => {
    setMovementType(r.tipo);
    setMovementAmount(r.monto !== null ? String(r.monto) : '');
    setMovementSourceId(r.origen || defaultWalletSource);
    setMovementExpenseDestId(r.destinoGasto);
    setMovementIncomeOriginId(r.origenIngreso);
    if (r.destinoIngreso) setMovementIncomeDestId(r.destinoIngreso);
    if (r.tipo === 'transfer' && r.destinoTransferencia) setMovementDestTransferId(r.destinoTransferencia);
    setMovementInstallments(String(r.cuotas || 1));
    const icono = r.categoria || fallbackIcon(r.tipo);
    setMovementIcon(icono);
    setIconLocked(false);
    // Sin concepto dicho: el nombre de la categoría
    setMovementName(r.concepto || (r.categoria ? getIconLabel(r.categoria) : ''));
  };

  const iniciarDictado = async () => {
    setErrorDictado('');
    setAviso({ fase: 'grabando' });
    try {
      const aprendido = cargarAprendizaje();
      // Bien entendido: monto, verbo y alguna cuenta o categoría
      const frases = await dictar(vocabularioDictado(data), setAviso);
      const mejor = interpretarMejor(frases, data, categoryHistory, aprendido);
      if (mejor) {
        setInterpretacion(mejor);
        setDictado(mejor.frase);
        aplicarRegistro(mejor.registro);
      } else if (frases.length === 0) {
        setErrorDictado('No se escuchó nada. Toca el micrófono e inténtalo de nuevo.');
      }
    } catch (e) {
      setErrorDictado(e instanceof Error ? e.message : 'No se pudo usar el dictado.');
    } finally {
      setAviso(null);
    }
  };

  if (!isOpen) return null;

  const handleSaveMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(movementAmount) || 0;
    if (amount <= 0) return;

    // Compra con tarjeta de crédito: se registra en la tarjeta (no mueve dinero de billeteras)
    if (isCardSource) {
      const cardId = movementSourceId.replace('tarjeta:', '');
      const card = data.creditCards.find(c => c.id === cardId);
      if (!card) return;
      const n = parseInt(movementInstallments, 10);
      aprenderCorrecciones();
      onSaveCardPurchase(cardId, {
        concept: movementName.trim() || 'Compra',
        amount,
        moneda: card.moneda || 'COP',
        icon: movementIcon,
        installments: n > 1 ? n : undefined
      });
      onClose();
      return;
    }

    let destType: 'none' | 'card' | 'deuda' | 'portfolio' | 'account' = 'none';
    let destId: string | undefined = undefined;
    let destName: string | undefined = undefined;

    if (movementType === 'expense') {
      if (movementExpenseDestId.startsWith('card:')) {
        const cardId = movementExpenseDestId.replace('card:', '');
        const card = data.creditCards.find(c => c.id === cardId);

        if (card) {
          const totalDeuda = calculateCardPurchasesTotal(card);
          if (amount > totalDeuda) {
            setConfirmConfig({
              isOpen: true,
              title: 'Monto Superior a la Deuda',
              message: `Estás ingresando un pago de ${formatCurrency(amount, card.moneda)}, pero la totalidad adeudada en "${card.name}" es de ${formatCurrency(totalDeuda, card.moneda)}.\n\nPor favor corrige el valor antes de continuar.`,
              confirmText: 'Entendido',
              cancelText: null,
              variant: 'warning',
              onConfirm: () => {}
            });
            return;
          }
        }

        destType = 'card';
        destId = cardId;
        destName = card ? cardLabel(card.name) : undefined;
      } else if (movementExpenseDestId.startsWith('deuda:')) {
        const dId = movementExpenseDestId.replace('deuda:', '');
        const deuda = deudasPorPagar.find(d => d.id === dId);
        destType = 'deuda';
        destId = dId;
        destName = deuda ? deuda.nombre : undefined;
      }
    } else if (movementType === 'income') {
      if (movementIncomeOriginId.startsWith('deuda:')) {
        const dId = movementIncomeOriginId.replace('deuda:', '');
        const deuda = deudasPorCobrar.find(d => d.id === dId);
        destType = 'deuda';
        destId = dId;
        destName = deuda ? deuda.nombre : undefined;
      }
    } else if (movementType === 'transfer') {
      if (movementDestTransferId.startsWith('portfolio:')) {
        const pId = movementDestTransferId.replace('portfolio:', '');
        const port = (data.portfolioItems || []).find(p => p.id === pId);
        destType = 'portfolio';
        destId = pId;
        destName = port ? port.nombre : undefined;
      } else if (movementDestTransferId.startsWith('billetera:')) {
        const bId = movementDestTransferId.replace('billetera:', '');
        const bill = data.billeteraItems.find(b => b.id === bId);
        destType = 'account';
        destId = bId;
        destName = bill ? bill.nombre : undefined;
      }
    }

    const selectedSourceId =
      movementType === 'income'
        ? movementIncomeDestId ||
          (data.billeteraItems[0] ? `billetera:${data.billeteraItems[0].id}` : '')
        : movementSourceId ||
          (data.billeteraItems[0] ? `billetera:${data.billeteraItems[0].id}` : '');

    // Sin concepto: si va a una tarjeta, una deuda o es una transferencia, el concepto es ese destino
    const defaultName = destName
      ? destName
      : movementType === 'expense'
        ? 'Gasto'
        : movementType === 'income'
        ? 'Ingreso'
        : 'Transferencia';

    aprenderCorrecciones();
    onSave({
      type: movementType,
      name: movementName.trim() || defaultName,
      amount,
      sourceAccountId: selectedSourceId,
      destinationType: destType,
      destinationId: destId,
      destinationName: destName,
      icon: movementIcon
    });

    onClose();
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto px-3 py-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-4 max-w-md w-full shadow-2xl ventana animate-scaleUp my-auto modal-card-scroll">
          {/* Header del Modal */}
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Registrar Movimiento</h3>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveMovement} className="space-y-3">
            {/* Izquierda: tipo, origen y destino. Derecha: categoría, concepto y monto */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-3 items-start">
              {/* Tipo detectado: se toca para cambiarlo */}
              <div className="relative">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Tipo
                  </label>
                <button
                  type="button"
                  aria-label="Tipo de movimiento"
                  onClick={() => setTipoAbierto(v => !v)}
                  className={`w-full flex items-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-bold border ${TIPOS[movementType].clase}`}
                >
                  {React.createElement(TIPOS[movementType].icono, { className: 'w-3.5 h-3.5' })}
                  {TIPOS[movementType].label}
                  <ChevronDown className={`w-3.5 h-3.5 ml-auto flex-shrink-0 transition-transform ${tipoAbierto ? 'rotate-180' : ''}`} />
                </button>
                {tipoAbierto && (
                  <div className="absolute left-0 top-full mt-1.5 z-10 w-48 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl ventana p-1">
                    {(Object.keys(TIPOS) as (keyof typeof TIPOS)[]).map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => { cambiarTipo(t); setTipoAbierto(false); }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <span className="flex items-center gap-2">
                          {React.createElement(TIPOS[t].icono, { className: `w-4 h-4 ${TIPOS[t].color}` })}
                          {TIPOS[t].label}
                        </span>
                        {movementType === t && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Categoría: se detecta sola; tocarla permite cambiarla */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Categoría
                </label>
                <button
                  type="button"
                  aria-label={`Categoría: ${getIconLabel(movementIcon)}`}
                  onClick={() => setIconPickerOpen(true)}
                  className="w-full flex items-center gap-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3 py-2.5 text-sm text-slate-800 dark:text-white text-left"
                >
                  {React.createElement(getIconComponent(movementIcon), { className: 'w-4 h-4 flex-shrink-0 text-blue-600 dark:text-blue-400' })}
                  <span className="truncate">{getIconLabel(movementIcon)}</span>
                </button>
              </div>

              {/* Origen */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Origen
                </label>
                {movementType === 'income' ? (
                  <CustomSelect
                    compacto
                    titulo="Selecciona origen"
                    value={movementIncomeOriginId}
                    onChange={val => setMovementIncomeOriginId(val)}
                    options={[
                      {
                        value: 'general',
                        label: 'General',
                        group: 'General'
                      },
                      ...deudasPorCobrar.map(d => ({
                        value: `deuda:${d.id}`,
                        label: `${d.nombre}${d.monto !== undefined && d.monto > 0 ? ` (${hideBalances ? '••••••' : formatCurrency(d.monto, d.moneda)})` : ''}`,
                        group: 'Deudas a favor'
                      }))
                    ]}
                  />
                ) : (
                  <CustomSelect
                    compacto
                    titulo="Selecciona origen"
                    value={movementSourceId}
                    onChange={val => {
                      setMovementSourceId(val);
                      if (movementType === 'transfer' && val === movementDestTransferId) {
                        const accounts = [
                          ...data.billeteraItems.map(b => `billetera:${b.id}`),
                          ...(data.portfolioItems || []).map(p => `portfolio:${p.id}`)
                        ];
                        const other = accounts.find(a => a !== val) || '';
                        setMovementDestTransferId(other);
                      }
                    }}
                    options={[
                      ...data.billeteraItems.map(b => ({
                        value: `billetera:${b.id}`,
                        label: b.nombre,
                        group: 'Cuentas'
                      })),
                      // Portafolio solo como origen de transferencias (no de gastos)
                      ...(movementType === 'transfer'
                        ? (data.portfolioItems || []).map(p => ({
                            value: `portfolio:${p.id}`,
                            label: p.nombre,
                            group: 'Portafolio'
                          }))
                        : []),
                      // Las tarjetas de crédito solo pueden ser origen de un gasto (compra)
                      ...(movementType === 'expense'
                        ? data.creditCards.map(c => ({
                            value: `tarjeta:${c.id}`,
                            label: c.name,
                            group: 'Tarjetas de Crédito'
                          }))
                        : [])
                    ]}
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Concepto
                </label>
                <input
                  type="text"
                  value={movementName}
                  onChange={e => {
                    const val = e.target.value;
                    setMovementName(val);
                    autoIcon(val, movementType);
                  }}
                  placeholder={
                    movementType === 'expense'
                      ? 'Ej. Supermercado, Almuerzo, Transporte'
                      : movementType === 'income'
                      ? 'Ej. Salario, Rendimiento, Pago de amigo'
                      : 'Ej. Retiro de cajero, Transferencia a bolsillo'
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Destino (no aplica a compras con tarjeta) */}
              {!isCardSource && (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Destino
                </label>
                {movementType === 'expense' ? (
                  <CustomSelect
                    compacto
                    titulo="Selecciona destino"
                    value={movementExpenseDestId}
                    onChange={val => setMovementExpenseDestId(val)}
                    options={[
                      {
                        value: 'none',
                        label: 'General',
                        group: 'General'
                      },
                      ...data.creditCards.map(c => {
                        const deuda = calculateCardPurchasesTotal(c);
                        return {
                          value: `card:${c.id}`,
                          label: `${c.name}${deuda > 0 ? ` (${hideBalances ? '••••••' : formatCurrency(deuda, c.moneda)})` : ''}`,
                          group: 'Tarjetas de Crédito'
                        };
                      }),
                      ...deudasPorPagar.map(d => ({
                        value: `deuda:${d.id}`,
                        label: `${d.nombre}${d.monto !== undefined && d.monto > 0 ? ` (${hideBalances ? '••••••' : formatCurrency(d.monto, d.moneda)})` : ''}`,
                        group: 'Deudas por pagar'
                      }))
                    ]}
                  />
                ) : movementType === 'income' ? (
                  <CustomSelect
                    compacto
                    titulo="Selecciona destino"
                    value={movementIncomeDestId}
                    onChange={val => setMovementIncomeDestId(val)}
                    options={[
                      // Los ingresos llegan a billeteras o al portafolio
                      ...data.billeteraItems.map(b => ({
                        value: `billetera:${b.id}`,
                        label: b.nombre,
                        group: 'Cuentas'
                      })),
                      ...(data.portfolioItems || []).map(p => ({
                        value: `portfolio:${p.id}`,
                        label: p.nombre,
                        group: 'Portafolio'
                      }))
                    ]}
                  />
                ) : (
                  <CustomSelect
                    compacto
                    titulo="Selecciona destino"
                    value={movementDestTransferId}
                    onChange={val => setMovementDestTransferId(val)}
                    options={[
                      ...data.billeteraItems
                        .filter(b => `billetera:${b.id}` !== movementSourceId && b.id !== movementSourceId)
                        .map(b => ({
                          value: `billetera:${b.id}`,
                          label: b.nombre,
                          group: 'Cuentas'
                        })),
                      ...(data.portfolioItems || [])
                        .filter(p => `portfolio:${p.id}` !== movementSourceId && p.id !== movementSourceId)
                        .map(p => ({
                          value: `portfolio:${p.id}`,
                          label: p.nombre,
                          group: 'Portafolio'
                        }))
                    ]}
                  />
                )}
              </div>

              )}
              {/* Monto: siempre en la columna derecha (aunque no haya destino) */}
              <div className="col-start-2">
                <AmountCalculatorInput
                  label="Monto"
                  value={movementAmount}
                  onChange={setMovementAmount}
                  placeholder="0"
                  required
                  calculadora={false}
                />
              </div>
            </div>

            {/* Compra con tarjeta: número de cuotas en lugar de destino */}
            {isCardSource && (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Cuotas
                </label>
                <CustomSelect
                  compacto
                  value={movementInstallments}
                  onChange={val => setMovementInstallments(val)}
                  options={INSTALLMENT_OPTIONS}
                />
                {parseInt(movementInstallments, 10) > 1 && (parseFloat(movementAmount) || 0) > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Cuota mensual: {formatCurrency((parseFloat(movementAmount) || 0) / parseInt(movementInstallments, 10))}
                  </p>
                )}
              </div>
            )}

          {/* Si es transferencia entre monedas distintas, mostrar conversión TRM */}
            {movementType === 'transfer' && (() => {
              const isSrcPort = movementSourceId.startsWith('portfolio:');
              const rSrcId = movementSourceId.replace('portfolio:', '').replace('billetera:', '');
              const srcAcc = isSrcPort
                ? (data.portfolioItems || []).find(p => p.id === rSrcId)
                : (data.billeteraItems || []).find(b => b.id === rSrcId);
              const srcCurr = srcAcc?.moneda || 'COP';

              const isDstPort = movementDestTransferId.startsWith('portfolio:');
              const rDstId = movementDestTransferId.replace('portfolio:', '').replace('billetera:', '');
              const dstAcc = isDstPort
                ? (data.portfolioItems || []).find(p => p.id === rDstId)
                : (data.billeteraItems || []).find(b => b.id === rDstId);
              const dstCurr = dstAcc?.moneda || 'COP';

              const isDiff = srcCurr !== dstCurr;
              const numAmt = parseFloat(movementAmount) || 0;
              const rate = data.dolarRate || 3600;
              const convertedAmt =
                srcCurr === 'USD' && dstCurr === 'COP'
                  ? numAmt * rate
                  : rate > 0
                  ? numAmt / rate
                  : 0;

              if (!isDiff || numAmt <= 0) return null;

              return (
                <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 rounded-2xl text-xs space-y-1.5 animate-fadeIn">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-medium">
                    <span>Tasa de cambio (TRM):</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-white">
                      1 USD = {formatCurrency(rate, 'COP')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-semibold">
                    <span>Se descuenta ({srcCurr}):</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      {hideBalances ? '••••••' : formatCurrency(numAmt, srcCurr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-semibold">
                    <span>Se acredita ({dstCurr}):</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {hideBalances ? '••••••' : formatCurrency(convertedAmt, dstCurr)}
                    </span>
                  </div>
                </div>
              );
            })()}
            {aviso?.fase === 'descargando' && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                Solo esta vez (190 MB). Después el dictado funciona sin internet.
              </p>
            )}
            {dictado && !errorDictado && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                Escuché: <span className="font-semibold text-slate-700 dark:text-slate-200">“{dictado}”</span>. Revisa y corrige antes de guardar.
              </p>
            )}
            {errorDictado && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 leading-snug">{errorDictado}</p>
            )}

            {/* Dictado, cancelar y guardar */}
            <div className="flex items-center gap-2 pt-1">
              {grabando ? (
                <button
                  type="button"
                  onClick={detenerDictado}
                  className="flex-1 min-w-0 h-12 flex items-center justify-center gap-2 px-3 rounded-2xl bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-bold text-xs leading-tight shadow-sm transition-colors"
                >
                  <Square className="w-4 h-4 flex-shrink-0 fill-current animate-pulse" />
                  Escuchando... toca para terminar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={iniciarDictado}
                  disabled={aviso !== null}
                  className="flex-1 min-w-0 h-12 flex items-center justify-center gap-2 px-3 rounded-2xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-70 text-white font-bold text-xs leading-tight shadow-sm transition-colors"
                >
                  {aviso ? <Loader2 className="w-5 h-5 flex-shrink-0 animate-spin" /> : <Mic className="w-5 h-5 flex-shrink-0" />}
                  {aviso?.fase === 'descargando'
                    ? `Descargando modelo de voz${aviso.progreso !== undefined ? ` ${Math.round(aviso.progreso * 100)}%` : '...'}`
                    : aviso?.fase === 'transcribiendo'
                      ? 'Transcribiendo...'
                      : dictado ? 'Dictar de nuevo' : 'Dictar movimiento'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cancelar"
                title="Cancelar"
                className="flex-shrink-0 w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300/80 dark:border-transparent flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <button
                type="submit"
                aria-label="Guardar movimiento"
                title="Guardar movimiento"
                className="flex-shrink-0 w-12 h-12 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-sm flex items-center justify-center transition-all"
              >
                <Check className="w-6 h-6" />
              </button>
            </div>
          </form>
        </div>
        {/* Selector manual de categoría */}
        <IconPickerModal
          isOpen={iconPickerOpen}
          onClose={() => setIconPickerOpen(false)}
          selectedIconId={movementIcon}
          tipo={movementType}
          onSelectIcon={id => { setMovementIcon(id); setIconLocked(true); }}
        />
      </div>
    </ModalPortal>
  );
};
