// =============================================================
// Dictado por voz
// En el teléfono usa el reconocedor de voz de Android (ventana de
// Google); en el navegador, el reconocimiento de voz del navegador.
// Devuelve las transcripciones posibles, de la más probable a la menos.
// =============================================================
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';

const IDIOMA = 'es-CO';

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
}
type ConstructorWeb = new () => ReconocedorWeb;

function reconocedorWeb(): ConstructorWeb | null {
  const w = window as unknown as { SpeechRecognition?: ConstructorWeb; webkitSpeechRecognition?: ConstructorWeb };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Escucha un dictado y devuelve las transcripciones posibles. Lanza un error con un mensaje para el usuario. */
export async function dictar(): Promise<string[]> {
  if (Capacitor.isNativePlatform()) {
    const permiso = await SpeechRecognition.checkPermissions();
    if (permiso.speechRecognition !== 'granted') {
      const pedido = await SpeechRecognition.requestPermissions();
      if (pedido.speechRecognition !== 'granted') {
        throw new Error('Permite el uso del micrófono a Mis Finanzas para dictar tus registros.');
      }
    }
    try {
      const res = await SpeechRecognition.start({
        language: IDIOMA,
        maxResults: 5,
        prompt: 'Dicta tu registro',
        partialResults: false,
        popup: true
      });
      return (res.matches || []).filter(Boolean);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Cerrar la ventana de dictado o no decir nada no es un error (Android devuelve un código numérico)
      if (/^-?\d+$/.test(msg.trim()) || /cancel|no match|didn't understand/i.test(msg)) return [];
      throw new Error('No se pudo usar el dictado. Revisa que el teléfono tenga el reconocimiento de voz de Google activo.');
    }
  }

  const Reconocedor = reconocedorWeb();
  if (!Reconocedor) throw new Error('Este dispositivo no permite dictar.');
  return new Promise((resolve, reject) => {
    const rec = new Reconocedor();
    rec.lang = IDIOMA;
    rec.maxAlternatives = 5;
    rec.interimResults = false;
    let resultado: string[] = [];
    rec.onresult = e => {
      const alternativas = e.results[0];
      resultado = Array.from({ length: alternativas.length }, (_, i) => alternativas[i].transcript);
    };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') resolve([]);
      else if (e.error === 'not-allowed') reject(new Error('Permite el uso del micrófono para dictar tus registros.'));
      else reject(new Error('No se pudo usar el dictado.'));
    };
    rec.onend = () => resolve(resultado);
    rec.start();
  });
}
