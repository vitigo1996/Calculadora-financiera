// =============================================================
// Comparación tolerante de palabras
// Para reconocer lo dictado aunque no sea idéntico a lo registrado:
// sin tildes, con sonidos parecidos (b/v, s/z/c, ll/y, qu/k, h muda)
// y con errores de una o dos letras.
// =============================================================

/** Minúsculas, sin tildes ni signos (deja letras, números y espacios). */
export function sinTildes(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Forma "fonética" de una palabra para comparar cómo suena. */
function fonetica(palabra: string): string {
  return palabra
    .replace(/ch/g, '#')
    .replace(/h/g, '')
    .replace(/#/g, 'ch')
    .replace(/qu/g, 'k')
    .replace(/c([aou])/g, 'k$1')
    .replace(/c([ei])/g, 's$1')
    .replace(/z/g, 's')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/x/g, 'ks')
    .replace(/(.)\1+/g, '$1');
}

/** Distancia de edición (Levenshtein) con corte temprano. */
function distancia(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let minFila = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < minFila) minFila = v;
    }
    if (minFila > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Grado de parecido entre dos palabras ya sin tildes:
 * 1 = iguales; 0.9 = suenan igual; 0.8 = un error en palabra larga; 0 = distintas.
 */
export function parecido(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const fa = fonetica(a);
  const fb = fonetica(b);
  if (fa === fb) return 0.9;
  const largo = Math.min(a.length, b.length);
  if (largo < 5 || (a[0] !== b[0] && fa[0] !== fb[0])) return 0;
  const d = distancia(fa, fb, 2);
  if (d === 1) return 0.8;
  if (d === 2 && largo >= 8) return 0.7;
  return 0;
}
