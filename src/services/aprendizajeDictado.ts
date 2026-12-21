// =============================================================
// Aprendizaje del dictado
// Guarda en el teléfono lo que la app aprende cuando corriges un
// registro dictado antes de guardarlo (cómo se transcriben tus
// cuentas y con qué palabras empiezas cada tipo de registro).
// =============================================================
import type { AprendizajeDictado } from './registroVoz';

const CLAVE = 'app_aprendizaje_dictado_v1';
const MAXIMO = 200;

export function cargarAprendizaje(): AprendizajeDictado {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE) || '{}');
    return {
      alias: Array.isArray(d.alias) ? d.alias : [],
      verbos: Array.isArray(d.verbos) ? d.verbos : []
    };
  } catch {
    return { alias: [], verbos: [] };
  }
}

/** Agrega lo aprendido; lo más reciente reemplaza lo anterior con el mismo texto. */
export function guardarAprendizaje(nuevo: AprendizajeDictado): void {
  if (!nuevo.alias.length && !nuevo.verbos.length) return;
  const actual = cargarAprendizaje();
  const unir = <T extends { texto: string }>(nuevos: T[], viejos: T[]) =>
    [...nuevos, ...viejos.filter(v => !nuevos.some(n => n.texto === v.texto))].slice(0, MAXIMO);
  try {
    localStorage.setItem(CLAVE, JSON.stringify({
      alias: unir(nuevo.alias, actual.alias),
      verbos: unir(nuevo.verbos, actual.verbos)
    }));
  } catch {
    // Sin almacenamiento disponible: no se aprende esta vez
  }
}
