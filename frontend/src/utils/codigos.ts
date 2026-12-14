/**
 * Sugerencia de código para un registro nuevo: el código más reciente + 1.
 *
 * La API no informa la fecha de creación, así que el "más reciente" es el
 * código con el número final más alto (GOL-013 → GOL-014, CAT-07 → CAT-08).
 * Conserva el prefijo y los ceros a la izquierda. Es solo una sugerencia:
 * el campo sigue siendo editable.
 */
export function sugerirSiguienteCodigo(codigos: readonly string[], maximo: number): string {
  const existentes = new Set(codigos.map((c) => c.trim().toUpperCase()));

  let base: { prefijo: string; numero: number; digitos: number } | null = null;
  for (const codigo of existentes) {
    const m = /^(.*?)(\d+)$/.exec(codigo);
    if (!m) continue;
    const numero = Number(m[2]);
    if (!Number.isSafeInteger(numero)) continue;
    if (!base || numero > base.numero) {
      base = { prefijo: m[1], numero, digitos: m[2].length };
    }
  }
  if (!base) return '';

  // Si el siguiente ya existe (códigos fuera de orden), se sigue avanzando.
  for (let n = base.numero + 1; n <= base.numero + 1000; n += 1) {
    const candidato = `${base.prefijo}${String(n).padStart(base.digitos, '0')}`;
    if (candidato.length > maximo) return '';
    if (!existentes.has(candidato)) return candidato;
  }
  return '';
}
