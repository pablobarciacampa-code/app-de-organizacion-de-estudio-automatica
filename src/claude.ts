// Acceso a las capacidades de Claude cuando la app se abre como app de Claude (artifact).
// Fuera de Claude (GitHub Pages, icono del iPhone) todo esto devuelve null y la app funciona como siempre.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Use = (name: string) => Promise<any>;

function use(): Use | null {
  const c = (window as any).claude;
  return c && typeof c.use === 'function' ? (name: string) => c.use(name) : null;
}

export const inClaude = (): boolean => use() !== null;

export async function claudeCap<T = any>(name: string): Promise<T | null> {
  const u = use();
  if (!u) return null;
  try { return (await u(name)) ?? null; } catch { return null; }
}
