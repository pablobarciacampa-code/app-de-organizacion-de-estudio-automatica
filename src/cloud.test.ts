import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedState } from './planner/seed';
import type { AppState } from './planner/types';

// ---- nube simulada ----
type Data = Record<string, unknown>;
const store = new Map<string, Data>();
const listeners = new Map<string, ((s: unknown) => void)[]>();
const downloads: string[] = [];
const snap = (path: string) => {
  const d = store.get(path);
  return { exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined), metadata: { fromCache: false } };
};
const fakeDb = {
  doc: (path: string) => ({
    get: async () => snap(path),
    set: async (d: Data) => { store.set(path, JSON.parse(JSON.stringify(d))); emit(path); },
    onSnapshot: (next: (s: unknown) => void) => {
      listeners.set(path, [...(listeners.get(path) ?? []), next]);
      queueMicrotask(() => next(snap(path)));
      return () => {};
    },
  }),
};
function emit(path: string) { for (const l of listeners.get(path) ?? []) queueMicrotask(() => l(snap(path))); }
/** Claude escribe en la nube (como haría db_write). */
function claudeWrites(path: string, fn: (d: Data) => Data) { store.set(path, fn(store.get(path)!)); emit(path); }

vi.mock('./claude', () => ({
  inClaude: () => true,
  claudeCap: async (name: string) => {
    if (name === 'db') return fakeDb;
    if (name === 'user') return { id: async () => 'u_pablo' };
    if (name === 'downloads') return { save: async (r: { filename: string }) => { downloads.push(r.filename); } };
    return null;
  },
}));

const g = globalThis as unknown as Record<string, unknown>;
g.window = { setTimeout, clearTimeout, setInterval: () => 0, addEventListener: () => {} };
g.document = { visibilityState: 'visible', addEventListener: () => {} };

const { Cloud } = await import('./cloud');
const PATH = 'data/users/u_pablo/plan';
const tick = () => new Promise((r) => setTimeout(r, 20));

function make(initial: AppState) {
  const seen: AppState[] = [];
  const toasts: string[] = [];
  const c = new Cloud(initial, { onRemote: (s) => seen.push(s), onStatus: () => {}, toast: (m) => toasts.push(m) });
  c.changedQuiet(initial);
  return { c, seen, toasts };
}

beforeEach(() => { store.clear(); listeners.clear(); downloads.length = 0; });

describe('nube', () => {
  it('primera vez: copia de seguridad y subida de los datos del navegador', async () => {
    const local = seedState();
    local.weekTests['2026-12-14'] = 'prueba';
    const { c } = make(local);
    await c.start(true);
    await tick();
    expect(downloads[0]).toMatch(/copia-antes-de-la-nube/);
    expect(store.get('data/users/u_pablo/copia-antes-de-la-nube')?.weekTests).toEqual({ '2026-12-14': 'prueba' });
    const doc = store.get(PATH)!;
    expect(doc.rev).toBe(1);
    expect((doc.weekTests as Data)['2026-12-14']).toBe('prueba');
  });

  it('si Claude cambia el documento, la app lo recarga sola', async () => {
    const { c, seen } = make(seedState());
    await c.start(false);
    await tick();
    claudeWrites(PATH, (d) => ({ ...d, rev: 2, weekTests: { '2026-12-21': 'de Claude' } }));
    await tick();
    expect(seen.at(-1)?.weekTests['2026-12-21']).toBe('de Claude');
  });

  it('cada guardado sube rev en 1', async () => {
    const { c } = make(seedState());
    await c.start(false);
    await tick();
    const s = { ...seedState(), weekTests: { x: '1' } };
    c.changed(s);
    await c.flush();
    expect(store.get(PATH)!.rev).toBe(2);
  });

  it('no pisa un cambio de Claude hecho a la vez', async () => {
    const { c, seen, toasts } = make(seedState());
    await c.start(false);
    await tick();
    // La app tiene un cambio pendiente y, antes de subirlo, Claude escribe.
    c.changed({ ...seedState(), weekTests: { mio: 'app' } });
    store.set(PATH, { ...store.get(PATH)!, rev: 5, weekTests: { claude: 'sí' } }); // sin avisar todavía
    await c.flush();
    expect(store.get(PATH)!.weekTests).toEqual({ claude: 'sí' });
    expect(store.get(PATH)!.rev).toBe(5);
    expect(seen.at(-1)?.weekTests).toEqual({ claude: 'sí' });
    expect(toasts.at(-1)).toMatch(/había cambiado/);
  });

  it('un documento con formato roto no se carga ni se pisa', async () => {
    store.set(PATH, { version: 1, units: 'nada' });
    const { c, seen } = make(seedState());
    await c.start(false);
    await tick();
    expect(seen).toHaveLength(0);
    expect(store.get(PATH)).toEqual({ version: 1, units: 'nada' });
  });
});
