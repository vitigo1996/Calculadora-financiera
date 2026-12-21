// =============================================================
// Dictado por voz
// En el teléfono transcribe dentro del dispositivo con Whisper
// (plugin nativo "Dictado"), sin Google ni internet; el modelo de
// voz se descarga una sola vez. En el navegador usa el
// reconocimiento de voz del navegador.
// =============================================================
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type FaseDictado = 'descargando' | 'grabando' | 'transcribiendo';
export interface AvisoDictado {
  fase: FaseDictado;
  /** Avance de la descarga del modelo, de 0 a 1 */
  progreso?: number;
}

interface DictadoNativo {
  estado(): Promise<{ compatible: boolean; modeloListo: boolean }>;
  descargarModelo(): Promise<void>;
  dictar(opciones: { prompt: string }): Promise<{ texto: string }>;
  otraVersion(): Promise<{ texto: string }>;
  detener(): Promise<void>;
  cancelar(): Promise<void>;
  addListener(evento: 'estadoDictado', fn: (e: { estado: 'grabando' | 'transcribiendo' }) => void): Promise<PluginListenerHandle>;
  addListener(evento: 'progresoModelo', fn: (e: { recibido: number; total: number }) => void): Promise<PluginListenerHandle>;
}

const Dictado = registerPlugin<DictadoNativo>('Dictado');

const mensaje = (e: unknown, defecto: string) =>
  e instanceof Error && e.message ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : defecto;

// Reconocimiento de voz del navegador (sin tipos en TypeScript)
interface ResultadoWeb { transcript: string }
interface EventoWeb { results: ArrayLike<ArrayLike<ResultadoWeb>> }
interface ReconocedorWeb {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  onresult: ((e: EventoWeb) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type ConstructorWeb = new () => ReconocedorWeb;

function reconocedorWeb(): ConstructorWeb | null {
  const w = window as unknown as { SpeechRecognition?: ConstructorWeb; webkitSpeechRecognition?: ConstructorWeb };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

let reconocedorActual: ReconocedorWeb | null = null;

/** El transcriptor a veces repite la misma frase dos veces seguidas: se deja una sola. */
export function sinRepeticiones(texto: string): string {
  const frases = texto.split(/(?<=[.!?])\s+/).filter(Boolean);
  const norma = (f: string) => f.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return frases.filter((f, i) => i === 0 || norma(f) !== norma(frases[i - 1])).join(' ').trim();
}

async function dictarNativo(prompt: string, aviso: (a: AvisoDictado) => void, bienEntendido?: (frases: string[]) => boolean): Promise<string[]> {
  const { compatible, modeloListo } = await Dictado.estado();
  if (!compatible) throw new Error('Este teléfono no es compatible con el dictado sin conexión.');

  if (!modeloListo) {
    aviso({ fase: 'descargando', progreso: 0 });
    const progreso = await Dictado.addListener('progresoModelo', e => {
      aviso({ fase: 'descargando', progreso: e.total > 0 ? e.recibido / e.total : undefined });
    });
    try {
      await Dictado.descargarModelo();
    } catch (e) {
      throw new Error(mensaje(e, 'No se pudo descargar el modelo de voz.'));
    } finally {
      await progreso.remove();
    }
  }

  const estado = await Dictado.addListener('estadoDictado', e => aviso({ fase: e.estado }));
  try {
    // Primero una transcripción rápida; si no se entiende bien, otra con el modelo completo
    const texto = sinRepeticiones((await Dictado.dictar({ prompt })).texto);
    if (!texto) return [];
    if (!bienEntendido || bienEntendido([texto])) return [texto];
    const otra = sinRepeticiones((await Dictado.otraVersion()).texto);
    return otra && otra !== texto ? [otra, texto] : [texto];
  } catch (e) {
    throw new Error(mensaje(e, 'No se pudo usar el dictado.'));
  } finally {
    await estado.remove();
  }
}

function dictarWeb(aviso: (a: AvisoDictado) => void): Promise<string[]> {
  const Reconocedor = reconocedorWeb();
  if (!Reconocedor) return Promise.reject(new Error('Este dispositivo no permite dictar.'));
  return new Promise((resolve, reject) => {
    const rec = new Reconocedor();
    reconocedorActual = rec;
    rec.lang = 'es-CO';
    rec.maxAlternatives = 5;
    rec.interimResults = false;
    let resultado: string[] = [];
    rec.onresult = e => {
      const alternativas = e.results[0];
      resultado = Array.from({ length: alternativas.length }, (_, i) => alternativas[i].transcript);
    };
    rec.onerror = e => {
      reconocedorActual = null;
      if (e.error === 'no-speech' || e.error === 'aborted') resolve([]);
      else if (e.error === 'not-allowed') reject(new Error('Permite el acceso al micrófono para poder dictar.'));
      else reject(new Error('No se pudo usar el dictado.'));
    };
    rec.onend = () => {
      reconocedorActual = null;
      resolve(resultado);
    };
    rec.start();
    aviso({ fase: 'grabando' });
  });
}

/**
 * Escucha un dictado y devuelve las transcripciones posibles (la más probable primero).
 * `prompt` orienta la transcripción con frases de ejemplo y los nombres registrados en la app.
 * Si `bienEntendido` dice que la primera no se entendió, se pide otra versión de la misma grabación.
 * Lanza un error con un mensaje para el usuario.
 */
export function dictar(prompt: string, aviso: (a: AvisoDictado) => void, bienEntendido?: (frases: string[]) => boolean): Promise<string[]> {
  return Capacitor.isNativePlatform() ? dictarNativo(prompt, aviso, bienEntendido) : dictarWeb(aviso);
}

/** Termina de escuchar y transcribe lo dicho hasta ahora. */
export function detenerDictado(): void {
  if (Capacitor.isNativePlatform()) void Dictado.detener();
  else reconocedorActual?.stop();
}

/** Termina de escuchar sin usar lo dicho. */
export function cancelarDictado(): void {
  if (Capacitor.isNativePlatform()) void Dictado.cancelar();
  else reconocedorActual?.abort();
}
