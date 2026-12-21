import React, { useMemo, useState } from 'react';
import {
  Banknote, CreditCard, TrendingUp, PiggyBank, ArrowLeftRight, ShoppingCart, Utensils, Coffee, Bike,
  Key, Home, Zap, Fuel, Bus, Wrench, Navigation, Car, Gamepad2, Tv, PartyPopper, Palmtree,
  Sparkles, ShoppingBag, HeartPulse, PawPrint, X, Sparkle, Search,
  Pizza, Wine, Croissant, Candy, Building2, Wifi, Smartphone, SprayCan, Sofa, WashingMachine, Hammer,
  Milestone, ShieldCheck, Pill, Smile, Glasses, Dumbbell, Brain, Scissors, Bath, Shirt, Footprints,
  Laptop, Gem, Gift, Package, Clapperboard, Camera, Plane, Hotel, Map, BookOpen, Pencil, Baby, Users,
  Cake, HandHeart, Briefcase, Store, Cloud, Truck, HandCoins, Landmark, Shield, Percent, Tags,
  BriefcaseBusiness, CalendarCheck, Award, FileSignature, Tag, KeyRound, BadgePercent, ChartLine, Armchair,
  HeartHandshake, Undo2, Coins, Trophy, ScrollText, Lightbulb, Droplet, Flame, ConciergeBell, Siren,
  Droplets, Receipt, TriangleAlert, Stethoscope, TestTube, Hospital, Volleyball, Flower2, Dices, Cigarette,
  CarFront, Stamp, School, University, Languages, BusFront, Blocks, HandHelping, Syringe, Boxes, Megaphone,
  UsersRound, Building, CircleDollarSign, ShieldPlus, Sprout, FileText, AlertTriangle
} from 'lucide-react';
import { CATEGORY_KEYWORDS, normalizeText } from '../../services/categoryPredictor';
import { ModalPortal } from './ModalPortal';

interface IconItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface IconCategory {
  title: string;
  ingreso?: boolean;
  items: IconItem[];
}

// Catálogo de categorías agrupado por tema.
// Los ids existentes se conservan para no alterar los registros guardados.
// `ingreso`: el grupo solo se ofrece al registrar un ingreso; los demás, en gastos y transferencias.
const ICON_CATEGORIES: IconCategory[] = [
  // ================= INGRESOS =================
  {
    title: 'Ingresos: trabajo',
    ingreso: true,
    items: [
      { id: 'salario', label: 'Salario y nómina', icon: BriefcaseBusiness },
      { id: 'prima', label: 'Prima, cesantías y vacaciones', icon: CalendarCheck },
      { id: 'bonos', label: 'Bonos y comisiones', icon: Award },
      { id: 'honorarios', label: 'Honorarios y freelance', icon: FileSignature },
    ]
  },
  {
    title: 'Ingresos: negocio y ventas',
    ingreso: true,
    items: [
      { id: 'ventas', label: 'Ventas del negocio', icon: Store },
      { id: 'venta_bienes', label: 'Venta de bienes', icon: Tag },
    ]
  },
  {
    title: 'Ingresos: rentas e inversiones',
    ingreso: true,
    items: [
      { id: 'arriendo_recibido', label: 'Arriendos recibidos', icon: KeyRound },
      { id: 'rendimientos', label: 'Intereses y rendimientos', icon: BadgePercent },
      { id: 'dividendos', label: 'Dividendos y ganancias', icon: ChartLine },
    ]
  },
  {
    title: 'Ingresos: apoyos y pensión',
    ingreso: true,
    items: [
      { id: 'pension', label: 'Pensión', icon: Armchair },
      { id: 'subsidios', label: 'Subsidios y auxilios', icon: Landmark },
      { id: 'apoyo_familiar', label: 'Apoyo familiar', icon: HeartHandshake },
      { id: 'regalo_recibido', label: 'Regalos recibidos', icon: Gift },
    ]
  },
  {
    title: 'Ingresos: reintegros y extraordinarios',
    ingreso: true,
    items: [
      { id: 'reembolsos', label: 'Reembolsos y devoluciones', icon: Undo2 },
      { id: 'cobro_prestamo', label: 'Cobro de préstamos', icon: Coins },
      { id: 'premios', label: 'Premios y loterías', icon: Trophy },
      { id: 'herencias', label: 'Herencias y otros extraordinarios', icon: ScrollText },
    ]
  },
  {
    title: 'Ingresos: otros',
    ingreso: true,
    items: [
      { id: 'pago', label: 'Otros ingresos', icon: Banknote },
    ]
  },

  // ================= GASTOS =================
  {
    title: 'Alimentación',
    items: [
      { id: 'mercado', label: 'Mercado', icon: ShoppingCart },
      { id: 'restaurante', label: 'Restaurante', icon: Utensils },
      { id: 'comida_rapida', label: 'Comida rápida', icon: Pizza },
      { id: 'domicilio', label: 'Domicilios', icon: Bike },
      { id: 'bebidas', label: 'Café y bebidas', icon: Coffee },
      { id: 'licores', label: 'Licores y bar', icon: Wine },
      { id: 'panaderia', label: 'Panadería y postres', icon: Croissant },
      { id: 'snacks', label: 'Mecato y snacks', icon: Candy },
    ]
  },
  {
    title: 'Vivienda y hogar',
    items: [
      { id: 'arriendo', label: 'Arriendo', icon: Key },
      { id: 'hipoteca', label: 'Hipoteca', icon: Home },
      { id: 'administracion', label: 'Administración', icon: Building2 },
      { id: 'energia', label: 'Energía', icon: Lightbulb },
      { id: 'agua', label: 'Agua y alcantarillado', icon: Droplet },
      { id: 'gas', label: 'Gas', icon: Flame },
      { id: 'servicios', label: 'Servicios públicos (varios)', icon: Zap },
      { id: 'internet', label: 'Internet y TV', icon: Wifi },
      { id: 'celular', label: 'Plan celular', icon: Smartphone },
      { id: 'servicio_domestico', label: 'Empleada y servicio doméstico', icon: ConciergeBell },
      { id: 'aseo', label: 'Aseo del hogar', icon: SprayCan },
      { id: 'muebles', label: 'Muebles y decoración', icon: Sofa },
      { id: 'electrodomesticos', label: 'Electrodomésticos', icon: WashingMachine },
      { id: 'reparaciones', label: 'Reparaciones', icon: Hammer },
      { id: 'seguridad', label: 'Seguridad y vigilancia', icon: Siren },
    ]
  },
  {
    title: 'Transporte',
    items: [
      { id: 'gasolina', label: 'Gasolina', icon: Fuel },
      { id: 'publico', label: 'Transporte público', icon: Bus },
      { id: 'apps', label: 'Taxi y apps', icon: Navigation },
      { id: 'parqueadero', label: 'Parqueadero', icon: Car },
      { id: 'peajes', label: 'Peajes', icon: Milestone },
      { id: 'mantenimiento', label: 'Mantenimiento', icon: Wrench },
      { id: 'lavado_vehiculo', label: 'Lavado de vehículo', icon: Droplets },
      { id: 'seguro_vehiculo', label: 'SOAT y seguro del vehículo', icon: ShieldCheck },
      { id: 'impuesto_vehiculo', label: 'Impuesto vehicular', icon: Receipt },
      { id: 'multas', label: 'Multas y comparendos', icon: TriangleAlert },
    ]
  },
  {
    title: 'Salud',
    items: [
      { id: 'salud', label: 'Médico y EPS', icon: HeartPulse },
      { id: 'prepagada', label: 'Medicina prepagada', icon: Stethoscope },
      { id: 'examenes', label: 'Exámenes y laboratorio', icon: TestTube },
      { id: 'hospital', label: 'Hospital y urgencias', icon: Hospital },
      { id: 'farmacia', label: 'Farmacia', icon: Pill },
      { id: 'odontologia', label: 'Odontología', icon: Smile },
      { id: 'optica', label: 'Óptica', icon: Glasses },
      { id: 'terapia', label: 'Psicología y terapia', icon: Brain },
    ]
  },
  {
    title: 'Deporte y bienestar',
    items: [
      { id: 'gimnasio', label: 'Gimnasio y deporte', icon: Dumbbell },
      { id: 'implementos_deportivos', label: 'Implementos deportivos', icon: Volleyball },
    ]
  },
  {
    title: 'Cuidado personal',
    items: [
      { id: 'peluqueria', label: 'Peluquería y barbería', icon: Scissors },
      { id: 'belleza', label: 'Belleza y spa', icon: Sparkle },
      { id: 'cuidado_personal', label: 'Aseo personal', icon: Bath },
      { id: 'cosmeticos', label: 'Cosméticos y perfumes', icon: Flower2 },
    ]
  },
  {
    title: 'Compras',
    items: [
      { id: 'ropa', label: 'Ropa', icon: Shirt },
      { id: 'calzado', label: 'Calzado', icon: Footprints },
      { id: 'tecnologia', label: 'Tecnología', icon: Laptop },
      { id: 'accesorios', label: 'Accesorios', icon: Gem },
      { id: 'regalos', label: 'Regalos', icon: Gift },
      { id: 'online', label: 'Compras online', icon: Package },
      { id: 'compras', label: 'Compras varias', icon: ShoppingBag },
    ]
  },
  {
    title: 'Entretenimiento',
    items: [
      { id: 'suscripciones', label: 'Streaming y música', icon: Tv },
      { id: 'cine', label: 'Cine', icon: Clapperboard },
      { id: 'eventos', label: 'Eventos y conciertos', icon: PartyPopper },
      { id: 'salidas', label: 'Salidas y rumba', icon: Sparkles },
      { id: 'juegos', label: 'Juegos', icon: Gamepad2 },
      { id: 'hobbies', label: 'Hobbies', icon: Camera },
      { id: 'apuestas', label: 'Apuestas y loterías', icon: Dices },
      { id: 'tabaco', label: 'Tabaco y vapeo', icon: Cigarette },
    ]
  },
  {
    title: 'Viajes',
    items: [
      { id: 'tiquetes', label: 'Tiquetes', icon: Plane },
      { id: 'hospedaje', label: 'Hospedaje', icon: Hotel },
      { id: 'paseos', label: 'Paseos', icon: Palmtree },
      { id: 'tours', label: 'Tours y actividades', icon: Map },
      { id: 'alquiler_vehiculo', label: 'Alquiler de vehículo', icon: CarFront },
      { id: 'documentos_viaje', label: 'Pasaporte, visas y seguro de viaje', icon: Stamp },
    ]
  },
  {
    title: 'Educación',
    items: [
      { id: 'educacion', label: 'Colegio', icon: School },
      { id: 'universidad', label: 'Universidad', icon: University },
      { id: 'idiomas', label: 'Idiomas', icon: Languages },
      { id: 'cursos', label: 'Cursos y libros', icon: BookOpen },
      { id: 'utiles', label: 'Útiles y papelería', icon: Pencil },
      { id: 'transporte_escolar', label: 'Transporte escolar', icon: BusFront },
    ]
  },
  {
    title: 'Familia',
    items: [
      { id: 'hijos', label: 'Hijos', icon: Baby },
      { id: 'guarderia', label: 'Guardería y niñera', icon: Blocks },
      { id: 'mesada_hijos', label: 'Mesada a hijos', icon: Coins },
      { id: 'apoyo_padres', label: 'Apoyo a padres y familiares', icon: HandHelping },
      { id: 'familia', label: 'Familia', icon: Users },
      { id: 'celebraciones', label: 'Celebraciones', icon: Cake },
      { id: 'donaciones', label: 'Donaciones', icon: HandHeart },
    ]
  },
  {
    title: 'Mascotas',
    items: [
      { id: 'mascota', label: 'Alimento y cuidado de mascota', icon: PawPrint },
      { id: 'veterinario', label: 'Veterinario', icon: Syringe },
    ]
  },
  {
    title: 'Trabajo y negocio',
    items: [
      { id: 'trabajo', label: 'Trabajo', icon: Briefcase },
      { id: 'negocio', label: 'Negocio', icon: Store },
      { id: 'insumos', label: 'Insumos y proveedores', icon: Boxes },
      { id: 'publicidad', label: 'Publicidad', icon: Megaphone },
      { id: 'pago_empleados', label: 'Pago a empleados', icon: UsersRound },
      { id: 'oficina', label: 'Oficina y coworking', icon: Building },
      { id: 'software', label: 'Software y nube', icon: Cloud },
      { id: 'envios', label: 'Envíos', icon: Truck },
    ]
  },
  {
    title: 'Obligaciones financieras',
    items: [
      { id: 'credito', label: 'Créditos y préstamos', icon: HandCoins },
      { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
      { id: 'intereses', label: 'Intereses', icon: Percent },
      { id: 'comisiones', label: 'Comisiones bancarias', icon: CircleDollarSign },
      { id: 'seguros', label: 'Seguros', icon: Shield },
      { id: 'seguridad_social', label: 'Seguridad social', icon: ShieldPlus },
      { id: 'pension_voluntaria', label: 'Pensión voluntaria', icon: Sprout },
      { id: 'impuestos', label: 'Impuestos', icon: Landmark },
      { id: 'tramites', label: 'Trámites y notaría', icon: FileText },
    ]
  },
  {
    title: 'Ahorro e inversión',
    items: [
      { id: 'ahorro', label: 'Ahorro', icon: PiggyBank },
      { id: 'inversion', label: 'Inversión', icon: TrendingUp },
      { id: 'transferencia', label: 'Transferencia', icon: ArrowLeftRight },
    ]
  },
  {
    title: 'Otros',
    items: [
      { id: 'imprevistos', label: 'Imprevistos', icon: AlertTriangle },
      { id: 'otros', label: 'Otros', icon: Tags },
    ]
  }
];

// Lista plana de todos los íconos disponibles
export const ALL_ICON_ITEMS: IconItem[] = ICON_CATEGORIES.flatMap(cat => cat.items);

// Equivalencias para íconos guardados con nombres antiguos
const LEGACY_ICON_ALIAS_MAP: Record<string, string> = {
  // Finanzas
  wallet: 'pago',
  building: 'administracion',
  credit_card: 'tarjeta',
  banknote: 'pago',
  coins: 'pago',
  circle_dollar: 'pago',
  dollar_sign: 'pago',
  etf: 'inversion',
  line_chart: 'inversion',
  candlestick: 'inversion',
  bitcoin: 'inversion',
  shield_check: 'ahorro',
  piggy_bank: 'ahorro',
  layers: 'transferencia',

  // Alimentación
  shopping_cart: 'mercado',
  utensils: 'restaurante',
  coffee: 'bebidas',
  pizza: 'comida_rapida',
  wine: 'licores',

  // Hogar
  home: 'hipoteca',
  zap: 'servicios',
  droplet: 'servicios',
  wifi: 'internet',
  hammer: 'mantenimiento',

  // Transporte
  car: 'parqueadero',
  fuel: 'gasolina',
  bus: 'publico',
  navigation: 'apps',
  plane: 'tiquetes',

  // Entretenimiento
  diversion: 'eventos',
  film: 'cine',
  tv: 'suscripciones',
  music: 'eventos',
  ticket: 'tiquetes',

  // General & Obligaciones
  shopping_bag: 'compras',
  regalo: 'regalos',
  dumbbell: 'gimnasio',
  heart_pulse: 'salud',
  sparkles: 'salidas',
  graduation_cap: 'educacion',
  paw_print: 'mascota',
  shield_alert: 'seguros',
  scale: 'impuestos',
  alert_circle: 'pago',
  briefcase: 'trabajo',
  file_text: 'pago',
  receipt: 'impuestos'
};

export function normalizeIconId(iconId?: string): string {
  if (!iconId) return 'pago';
  const clean = iconId.toLowerCase().trim();
  if (ALL_ICON_ITEMS.some(i => i.id === clean)) {
    return clean;
  }
  return LEGACY_ICON_ALIAS_MAP[clean] || 'pago';
}

export function getIconComponent(iconId?: string): React.ComponentType<{ className?: string }> {
  const normalizedId = normalizeIconId(iconId);
  const found = ALL_ICON_ITEMS.find(i => i.id === normalizedId);
  return found ? found.icon : Banknote;
}

export function getIconLabel(iconId?: string): string {
  const normalizedId = normalizeIconId(iconId);
  const found = ALL_ICON_ITEMS.find(i => i.id === normalizedId);
  return found ? found.label : 'Categoría';
}

/** Tipo de registro: un ingreso solo ve categorías de ingreso; gastos y transferencias, las demás. */
export type TipoRegistro = 'expense' | 'income' | 'transfer';

interface IconPickerProps {
  selectedIconId?: string;
  onSelectIcon: (iconId: string) => void;
  tipo?: TipoRegistro;
}

/** Indica si una categoría coincide con el texto buscado (nombre, grupo o palabras clave). */
function matchesQuery(item: IconItem, groupTitle: string, q: string): boolean {
  if (!q) return true;
  const label = normalizeText(item.label);
  if (label.includes(q) || normalizeText(groupTitle).includes(q)) return true;
  return (CATEGORY_KEYWORDS[item.id] || []).some(k => k.startsWith(q) || (q.length >= 4 && k.includes(q)));
}

const IconPicker: React.FC<IconPickerProps> = ({ selectedIconId = 'pago', onSelectIcon, tipo }) => {
  const activeNormalized = normalizeIconId(selectedIconId);
  const [query, setQuery] = useState('');
  const q = normalizeText(query);

  // Grupos filtrados por la búsqueda (se ocultan los grupos vacíos)
  const groups = useMemo(
    () => ICON_CATEGORIES
      .filter(cat => !tipo || Boolean(cat.ingreso) === (tipo === 'income'))
      .map(cat => ({ ...cat, items: cat.items.filter(it => matchesQuery(it, cat.title, q)) }))
      .filter(cat => cat.items.length > 0),
    [q, tipo]
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      {/* Buscador: por nombre de categoría o por lo que compraste (ej. "uber", "netflix") */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar categoría o comercio..."
          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl pl-9 pr-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
        />
      </div>

      <div className="flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain p-1 pr-2 scrollbar-thin">
        {groups.length === 0 && (
          <p className="text-center text-xs text-slate-400 py-6">Sin resultados. Prueba con otra palabra.</p>
        )}
        {groups.map(cat => (
          <div key={cat.title} className="space-y-2">
            <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 sticky top-0 bg-white/95 dark:bg-slate-900/95 py-1 z-10 backdrop-blur-sm">
              {cat.title}
            </h5>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {cat.items.map(item => {
                const Icon = item.icon;
                const isSelected = activeNormalized === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIcon(item.id)}
                    className={`p-2.5 rounded-2xl border flex items-center gap-2.5 transition-all text-left ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-500 shadow-md ring-2 ring-blue-400/50 scale-[1.02]'
                        : 'bg-slate-50 dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className={`p-1.5 rounded-xl ${isSelected ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border border-slate-200/80 dark:border-slate-800'}`}>
                      <Icon className="w-4 h-4 flex-shrink-0" />
                    </div>
                    <span className="text-xs font-semibold leading-tight line-clamp-2">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface IconPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedIconId?: string;
  onSelectIcon: (iconId: string) => void;
  title?: string;
  tipo?: TipoRegistro;
}

export const IconPickerModal: React.FC<IconPickerModalProps> = ({
  isOpen,
  onClose,
  selectedIconId = 'pago',
  onSelectIcon,
  title = 'Seleccionar Categoría',
  tipo
}) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-5 max-w-md w-full shadow-2xl ventana animate-scaleUp h-[80vh] flex flex-col my-auto modal-card-scroll">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-3">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Un solo deslizador: el de la lista de categorías */}
          <div className="flex-1 min-h-0">
            <IconPicker
              selectedIconId={selectedIconId}
              tipo={tipo}
              onSelectIcon={(iconId) => {
                onSelectIcon(iconId);
                onClose();
              }}
            />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
