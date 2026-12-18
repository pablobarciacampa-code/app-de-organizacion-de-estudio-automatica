// Persistencia en el navegador (IndexedDB) con Dexie. Se guarda el estado completo como un documento.
import Dexie, { type Table } from 'dexie';
import type { AppState } from './planner/types';
import { seedState } from './planner/seed';

interface Row { key: string; value: AppState }

class EstudioDB extends Dexie {
  kv!: Table<Row, string>;
  constructor() {
    super('app-estudio');
    this.version(1).stores({ kv: 'key' });
  }
}

export const db = new EstudioDB();

export async function loadState(): Promise<AppState> {
  const row = await db.kv.get('state');
  if (row?.value?.version === 2) return normalize(row.value);
  const s = seedState();
  await db.kv.put({ key: 'state', value: s });
  return s;
}

export async function saveState(s: AppState): Promise<void> {
  await db.kv.put({ key: 'state', value: s });
}

/** Completa campos que falten (por ejemplo, al importar una copia antigua). */
export function normalize(s: AppState): AppState {
  const seed = seedState();
  return {
    ...seed,
    ...s,
    settings: { ...seed.settings, ...s.settings },
    placeOverrides: s.placeOverrides ?? [],
    pins: s.pins ?? [],
    logs: s.logs ?? {},
    checks: s.checks ?? {},
    weekTests: s.weekTests ?? {},
  };
}
