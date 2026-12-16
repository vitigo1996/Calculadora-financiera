import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { useTheme } from '../../context/ThemeContext';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { formatCurrency } from '../../services/financeCalculations';
import { PersonProfile, ExpenseSplitMethod, BudgetMethodId, CustomBudgetSplit } from '../../models/finance';
import { BUDGET_METHODS, DEFAULT_CUSTOM_SPLIT } from '../../services/financialAdvisorService';
import {
  Sun,
  Moon,
  Coins,
  Sliders,
  RefreshCw,
  PieChart,
  ChevronRight,
  ChevronDown,
  Wallet,
  Eye,
  EyeOff,
  Download,
  Upload,
  FileSpreadsheet,
  Settings,
  GraduationCap,
  Info,
  Bell,
  BellOff,
  Database
} from 'lucide-react';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';
import { StorageService } from '../../services/storageService';
import { parseBackupText } from '../../services/dataValidation';
import { AppFinanceData } from '../../models/finance';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { TutorialModal } from './TutorialModal';
import { AcercaDeModal } from './AcercaDeModal';
import { getReminderConfig, saveReminderConfig, ReminderConfig } from '../../services/reminderService';

export const AjustesView: React.FC = () => {
  const {
    data,
    updatePeople,
    updateExpenseSplitMethod,
    updateAnalysisMethod,
    baseCurrency,
    setBaseCurrency,
    resetToDefault,
    importData,
    hideBalances,
    toggleHideBalances
  } = useFinance();
  const { theme, toggleTheme } = useTheme();

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showAcercaDe, setShowAcercaDe] = useState(false);
  const [isRecordatorioExpanded, setIsRecordatorioExpanded] = useState(false);
  const [isRespaldoExpanded, setIsRespaldoExpanded] = useState(false);
  const [reminder, setReminder] = useState<ReminderConfig>(getReminderConfig);
  const [reminderSinPermiso, setReminderSinPermiso] = useState(false);
  const cambiarRecordatorio = async (c: ReminderConfig) => {
    setReminder(c);
    setReminderSinPermiso(!(await saveReminderConfig(c)));
  };
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // --- Respaldo de datos ---
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<AppFinanceData | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ title: string; message: string; variant: 'success' | 'danger' } | null>(null);

  // Ejecuta una exportación y muestra el error si falla (o si el usuario cancela el menú compartir)
  const runExport = async (kind: 'json' | 'excel') => {
    try {
      if (kind === 'json') await StorageService.exportJSON(data);
      else await StorageService.exportExcel(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Cerrar el menú "Compartir" sin elegir destino no es un error
      if (/cancel/i.test(msg)) return;
      setBackupNotice({ title: 'Error al exportar', message: msg, variant: 'danger' });
    }
  };

  // Lee el archivo seleccionado, lo valida y pide confirmación antes de reemplazar
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    const result = parseBackupText(await file.text());
    if (!result.ok) {
      setBackupNotice({ title: 'Respaldo inválido', message: result.error, variant: 'danger' });
      return;
    }
    setPendingImport(result.data);
  };
  const [isIngresosExpanded, setIsIngresosExpanded] = useState(false);

  // Asegurar 4 aportantes fijos
  const getPerson = (index: number): PersonProfile => {
    if (data.people && data.people[index]) {
      return data.people[index];
    }
    return {
      id: `p-${index + 1}`,
      name: index === 0 ? 'Yo' : `Persona ${index + 1}`,
      monthlyIncome: 0,
      healthPensionRate: index === 0 ? 0.08 : 0,
      enabled: index === 0
    };
  };

  const peopleList: PersonProfile[] = [
    getPerson(0),
    getPerson(1),
    getPerson(2),
    getPerson(3)
  ];

  const splitMethod: ExpenseSplitMethod = data.expenseSplitMethod || 'proportional';

  // Método de análisis de finanzas; el personalizado se guarda solo si suma 100 %
  // Un método que ya no existe (p. ej. 60/20/20 guardado antes) se muestra como 50/30/20
  const analysisMethod: BudgetMethodId = BUDGET_METHODS.some(m => m.id === data.analysisMethod) ? data.analysisMethod! : '50/30/20';
  const [customSplit, setCustomSplit] = useState<CustomBudgetSplit>(data.customBudgetSplit || DEFAULT_CUSTOM_SPLIT);
  const customTotal = customSplit.necesidades + customSplit.deseos + customSplit.ahorro;
  const handleCustomSplit = (key: keyof CustomBudgetSplit, value: string) => {
    const next = { ...customSplit, [key]: Math.max(0, Math.min(100, Math.round(Number(value) || 0))) };
    setCustomSplit(next);
    if (next.necesidades + next.deseos + next.ahorro === 100) updateAnalysisMethod('custom', next);
  };

  // Actualizar ingreso de aportante
  const handleUpdateIncome = (index: number, incomeValue: number) => {
    const updated = [...peopleList];
    const prevPerson = updated[index];
    const isPrimary = index === 0;
    const isEnabled = isPrimary ? true : incomeValue > 0;

    updated[index] = {
      ...prevPerson,
      monthlyIncome: incomeValue,
      enabled: isEnabled
    };

    updatePeople(updated);
  };

  // Calcular total de ingreso familiar
  const totalCombinedIncome = peopleList.reduce((sum, p) => sum + (p.monthlyIncome || 0), 0);

  // ==========================================
  // VISTA PRINCIPAL: MENÚ GENERAL DE AJUSTES
  // ==========================================
  return (
    <div className="space-y-6 animate-fadeIn pb-24">
      {/* Contenedor Principal Unificado con divisiones idénticas */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm transition-colors divide-y divide-slate-200 dark:divide-slate-800">
        {/* Encabezado */}
        <div className="p-4 rounded-t-3xl bg-slate-100 dark:bg-slate-800/70 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">AJUSTES</span>
          <InfoButton onClick={() => setInfoModalTitle('Ajustes')} />
        </div>

        {/* 1. MODO VISUAL */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Modo Visual</h4>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700 shadow-sm transition-all"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                <span>Oscuro</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Claro</span>
              </>
            )}
          </button>
        </div>

        {/* 2. OCULTAR SALDOS */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Ocultar Saldos</h4>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleHideBalances}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm transition-all ${
              hideBalances
                ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700'
            }`}
          >
            {hideBalances ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Oculto</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Visible</span>
              </>
            )}
          </button>
        </div>

        {/* 3. MONEDA BASE */}
        <div className="p-4 flex items-center justify-between relative z-40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Moneda Base</h4>
            </div>
          </div>

          <CustomSelect
            value={baseCurrency}
            onChange={(val) => setBaseCurrency(val as 'COP' | 'USD')}
            options={[
              { value: 'COP', label: 'COP ($)' },
              { value: 'USD', label: 'USD ($)' }
            ]}
            fullWidth={false}
            align="right"
            className="w-28"
          />
        </div>

        {/* 4. INGRESOS (BOTÓN CON SUBMENÚ DINÁMICO) */}
        <div className="transition-colors">
          <button
            type="button"
            onClick={() => setIsIngresosExpanded(!isIngresosExpanded)}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-slate-800 dark:text-white text-sm">Ingresos</h4>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-xs sm:text-sm text-blue-600 dark:text-blue-400">
                {formatCurrency(totalCombinedIncome)}
              </span>
              <div className="flex items-center text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors">
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isIngresosExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
              </div>
            </div>
          </button>

          {/* Submenú desplegable de los 4 ingresos */}
          {isIngresosExpanded && (
            <div className="bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70 animate-fadeIn">
              {[0, 1, 2, 3].map((idx) => {
                const person = peopleList[idx];
                const label = idx === 0 ? 'Yo' : `Persona ${idx + 1}`;

                return (
                  <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs truncate">
                      {label}
                    </span>

                    <AmountCalculatorInput
                      label=""
                      value={person.monthlyIncome ? String(person.monthlyIncome) : ''}
                      onChange={v => handleUpdateIncome(idx, parseFloat(v) || 0)}
                      className="w-44 flex-shrink-0"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. MÉTODO DE ANÁLISIS */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
                <PieChart className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-slate-800 dark:text-white text-sm leading-tight">
                  <span>Método de</span>
                  <span className="block">Análisis</span>
                </h4>
              </div>
            </div>

            <CustomSelect
              value={analysisMethod}
              onChange={(val) => updateAnalysisMethod(val, val === 'custom' ? customSplit : undefined)}
              options={BUDGET_METHODS.map(m => ({ value: m.id, label: m.label }))}
              fullWidth={false}
              align="right"
              className="w-40 sm:w-48"
              title="Método de análisis"
            />
          </div>

          {analysisMethod === 'custom' ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-2">
                {([['necesidades', 'Gastos fijos'], ['deseos', 'Gastos variables'], ['ahorro', 'Ahorro']] as const).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">{label}</span>
                    <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 focus-within:border-blue-500">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={customSplit[key]}
                        onChange={e => handleCustomSplit(key, e.target.value)}
                        className="w-full min-w-0 py-2 bg-transparent text-sm font-mono font-bold text-slate-900 dark:text-white outline-none"
                      />
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">%</span>
                    </div>
                  </label>
                ))}
              </div>
              <p className={`text-[11px] font-semibold ${customTotal === 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {customTotal === 100 ? 'Suma 100 %' : `Suma ${customTotal} %: debe sumar 100 % para guardarse`}
              </p>
            </div>
          ) : null}
        </div>

        {/* 6. MÉTODO DE REPARTO */}
        <div className="p-4 flex items-center justify-between gap-2 sm:gap-3 relative z-30">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="font-bold text-slate-800 dark:text-white text-sm leading-tight">
                <span>Método de</span>
                <span className="block">Reparto</span>
              </h4>
            </div>
          </div>

          <CustomSelect
            value={splitMethod}
            onChange={(val) => updateExpenseSplitMethod(val as ExpenseSplitMethod)}
            options={[
              { value: 'proportional', label: 'Proporcional (%)' },
              { value: 'equal', label: '50 / 50 Equitativo' }
            ]}
            fullWidth={false}
            align="right"
            className="w-40 sm:w-48"
          />
        </div>

        {/* 7. RECORDATORIO DIARIO (DESPLEGABLE) */}
        <div>
          <button
            type="button"
            onClick={() => setIsRecordatorioExpanded(!isRecordatorioExpanded)}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Recordatorio</h4>
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-transform duration-200 ${isRecordatorioExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
          </button>
          {isRecordatorioExpanded && (
            <div className="bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70 animate-fadeIn">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block font-semibold text-slate-700 dark:text-slate-200 text-xs">Aviso diario</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">Si en el día no registras nada</span>
                </div>
                <button
                  type="button"
                  onClick={() => cambiarRecordatorio({ ...reminder, enabled: !reminder.enabled })}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm transition-all flex-shrink-0 ${
                    reminder.enabled
                      ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700'
                  }`}
                >
                  {reminder.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
                  <span>{reminder.enabled ? 'Activo' : 'Apagado'}</span>
                </button>
              </div>
              {reminder.enabled && (
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">Hora del aviso</span>
                  <input
                    type="time"
                    value={reminder.time}
                    onChange={e => e.target.value && cambiarRecordatorio({ ...reminder, time: e.target.value })}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700 dark:[color-scheme:dark]"
                  />
                </div>
              )}
              {reminder.enabled && reminderSinPermiso && (
                <p className="px-4 py-3 text-[11px] font-semibold text-amber-700 dark:text-amber-400 leading-snug">
                  Permite las notificaciones de Mis Finanzas en los ajustes del teléfono para recibir el aviso.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 8. RESPALDO DE DATOS (DESPLEGABLE) */}
        <div>
          <button
            type="button"
            onClick={() => setIsRespaldoExpanded(!isRespaldoExpanded)}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Respaldo de datos</h4>
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-transform duration-200 ${isRespaldoExpanded ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
          </button>
          {isRespaldoExpanded && (
            <div className="bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 animate-fadeIn">
              <div className="px-4 py-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => runExport('json')}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Exportar respaldo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Importar respaldo
                </button>
                <button
                  type="button"
                  onClick={() => runExport('excel')}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Exportar Excel
                </button>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>

        {/* 9. TUTORIAL */}
        <button
          type="button"
          onClick={() => setShowTutorial(true)}
          className="w-full p-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Tutorial</h4>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

        {/* 10. ACERCA DE */}
        <button
          type="button"
          onClick={() => setShowAcercaDe(true)}
          className="w-full p-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Acerca de</h4>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

        {/* 11. RESTABLECER */}
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-rose-50/50 dark:hover:bg-rose-950/30 transition-colors text-left group rounded-b-3xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-200/60 dark:border-rose-800/40 shadow-xs flex-shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-rose-600 dark:text-rose-400 text-sm">Restablecer</h4>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

      </div>

      <TutorialModal isOpen={showTutorial} onClose={() => setShowTutorial(false)} />
      <AcercaDeModal isOpen={showAcercaDe} onClose={() => setShowAcercaDe(false)} />

      {/* Modal de confirmación para restablecer datos */}
      <ConfirmModal
        isOpen={showResetConfirm}
        title="Restablecer"
        message="¿Estás seguro de restablecer? Esta acción no se puede deshacer."
        confirmText="Restablecer"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          resetToDefault();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />

      {/* Confirmación antes de reemplazar los datos con un respaldo */}
      <ConfirmModal
        isOpen={pendingImport !== null}
        title="Importar respaldo"
        message="Los datos actuales se reemplazarán por los del respaldo. Se recomienda exportar un respaldo antes de continuar."
        confirmText="Importar"
        cancelText="Cancelar"
        variant="warning"
        onConfirm={() => {
          const result = pendingImport ? importData(pendingImport) : null;
          setPendingImport(null);
          if (result && !result.ok) {
            setBackupNotice({ title: 'Respaldo inválido', message: result.error, variant: 'danger' });
          } else if (result) {
            setBackupNotice({
              title: 'Respaldo importado',
              message: ['Los datos se restauraron correctamente.', ...result.warnings].join('\n'),
              variant: 'success'
            });
          }
        }}
        onCancel={() => setPendingImport(null)}
      />

      {/* Resultado de importación/exportación */}
      <ConfirmModal
        isOpen={backupNotice !== null}
        title={backupNotice?.title}
        message={backupNotice?.message || ''}
        confirmText="Entendido"
        cancelText={null}
        variant={backupNotice?.variant}
        onConfirm={() => setBackupNotice(null)}
        onCancel={() => setBackupNotice(null)}
      />

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
