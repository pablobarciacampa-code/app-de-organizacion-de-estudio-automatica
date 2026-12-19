// Sincronización con la base de datos del artifact de Claude.
//
// Dentro de Claude, la fuente de verdad es un único documento por usuario:
//   data/users/<id>/plan
// La copia de IndexedDB (db.ts) queda como caché para abrir rápido y para trabajar sin conexión;
// los cambios hechos sin red se suben solos al volver la conexión.
// Fuera de Claude (GitHub Pages, icono del iPhone) no hay nube y todo sigue en el navegador.
//
// Control de versiones: el documento lleva `rev` (sube en 1 con cada guardado). Antes de guardar,
// la app vuelve a leer el documento; si ha cambiado desde la última vez que lo vio (por ejemplo,
// porque Claude lo ha editado), NO lo pisa: carga la versión de la nube y guarda la suya como copia local.

import type { AppState } from './planner/types';
import { loadMeta, normalize, saveBackup, saveMeta, saveState, type SyncMeta } from './db';
import { claudeCap } from './claude';
import { exportJSON } from './export/exporters';

export const DOC_NAME = 'plan';
export const MIGRATION_COPY = 'copia-antes-de-la-nube';

export type SyncStatus = 'local' | 'conectando' | 'nube' | 'guardando' | 'sin-conexion' | 'error';

/** Campos que la nube añade al estado de la app. */
export interface CloudFields { rev: number; updatedAt: string; updatedBy: string }

interface Snap { exists: boolean; data(): Record<string, unknown> | undefined; metadata?: { fromCache: boolean } }
interface DocRef {
  get(): Promise<Snap>;
  set(d: Record<string, unknown>): Promise<void>;
  onSnapshot(next: (s: Snap) => void, err?: (e: { code: string }) => void): () => void;
}
interface DB { doc(path: string): DocRef }
interface User { id(): Promise<string | null> }

export interface CloudCallbacks {
  /** La nube trae un estado distinto: la app debe mostrarlo. */
  onRemote: (s: AppState) => void;
  onStatus: (st: SyncStatus, detail?: string) => void;
  toast: (msg: string) => void;
}

/** JSON con las claves ordenadas, para comparar documentos. */
export const canon = (v: unknown) =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, (x as Record<string, unknown>)[q]]))
      : x);

/** Quita valores `undefined` y cualquier cosa que no sea JSON. */
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const MAX_BYTES = 230_000; // el límite de un documento es 256 KiB

/** Si el documento crece demasiado, se olvidan las marcas (Hecha / A medias) de hace más de 45 días.
 *  Los balances del día (logs) y el progreso de las unidades no se tocan. */
export function compact(s: AppState, today = new Date()): AppState {
  if (JSON.stringify(s).length < MAX_BYTES) return s;
  const limit = new Date(today.getTime() - 45 * 864e5).toISOString().slice(0, 10);
  const checks = Object.fromEntries(Object.entries(s.checks).filter(([d]) => d >= limit));
  return { ...s, checks };
}

/** Convierte un documento de la nube en estado de la app; null si no tiene el formato esperado. */
export function fromCloud(d: Record<string, unknown> | undefined): AppState | null {
  if (!d || d.version !== 2 || !Array.isArray(d.units) || !Array.isArray(d.subjects) || !Array.isArray(d.schedule)) return null;
  const { rev: _r, updatedAt: _u, updatedBy: _b, ...rest } = d;
  return normalize(plain(rest) as unknown as AppState);
}

export function toCloud(s: AppState, rev: number): AppState & CloudFields {
  return { ...plain(compact(s)), rev, updatedAt: new Date().toISOString(), updatedBy: 'app' };
}

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej({ code: 'timeout' }), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });

export class Cloud {
  private ref: DocRef | null = null;
  private copyRef: DocRef | null = null;
  private meta: SyncMeta = { dirty: false, seen: null, rev: 0 };
  private latest: AppState;
  private edits = 0; // sube con cada cambio local
  private pushing = false;
  private again = false;
  private ready = false; // ya se ha leído la nube por primera vez
  private hadLocal = false;
  private timer: number | undefined;
  private cb: CloudCallbacks;

  constructor(initial: AppState, cb: CloudCallbacks) {
    this.latest = initial;
    this.cb = cb;
  }

  /** Conecta con la nube si la app está abierta dentro de Claude. */
  async start(hadLocal: boolean): Promise<void> {
    this.hadLocal = hadLocal;
    this.meta = await loadMeta();
    const [db, user] = await Promise.all([claudeCap<DB>('db'), claudeCap<User>('user')]);
    if (!db || !user) { this.cb.onStatus('local'); return; }
    const id = await user.id().catch(() => null);
    if (!id) { this.cb.onStatus('local', 'Sin sesión de Claude: se guarda solo en este navegador.'); return; }
    this.cb.onStatus('conectando');
    this.ref = db.doc(`data/users/${id}/${DOC_NAME}`);
    this.copyRef = db.doc(`data/users/${id}/${MIGRATION_COPY}`);

    // Si en 10 s no contesta, se avisa (pero se sigue esperando).
    const slow = window.setTimeout(() => {
      if (!this.ready) this.cb.onStatus('sin-conexion', 'No llego a tu cuenta todavía. Lo que hagas se guarda aquí y se subirá solo.');
    }, 10_000);

    // Se escucha el documento una sola vez: trae la primera lectura y los cambios posteriores (de Claude o de otro dispositivo).
    this.ref.onSnapshot((snap) => {
      if (snap.metadata?.fromCache) return; // solo lo confirmado por el servidor
      window.clearTimeout(slow);
      if (!this.ready) { this.ready = true; void this.first(snap); }
      else this.remote(snap);
    }, (e) => {
      window.clearTimeout(slow);
      this.cb.onStatus('error', `Se ha perdido la conexión con tu cuenta (${e?.code ?? 'error'}). Recarga la app más tarde.`);
    });

    // Al volver a la app o recuperar la red: subir lo pendiente o comprobar si hay cambios nuevos.
    const wake = () => { if (document.visibilityState === 'visible') void this.check(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', () => void this.check());
    window.setInterval(() => { if (this.meta.dirty) void this.flush(); }, 30_000);
  }

  /** Estado inicial leído de este navegador (no cuenta como cambio). */
  changedQuiet(s: AppState): void { this.latest = s; }

  /** Cambio hecho en la app. La copia local ya está guardada; aquí se programa la subida. */
  changed(s: AppState): void {
    this.latest = s;
    this.edits++;
    if (!this.meta.dirty) { this.meta = { ...this.meta, dirty: true }; void saveMeta(this.meta); }
    if (!this.ref || !this.ready) return; // se subirá al conectar
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), 700);
  }

  // ---- primera lectura ----
  private async first(snap: Snap): Promise<void> {
    if (!snap.exists) { await this.migrate(); return; }
    const data = snap.data();
    const remote = fromCloud(data);
    const c = canon(data);
    if (!remote) { this.badFormat(); return; }
    if (this.meta.dirty && this.meta.seen === c) {
      // Cambios hechos sin conexión sobre la última versión: se suben.
      await this.flush();
    } else if (this.meta.dirty && canon(this.latest) !== canon(remote)) {
      // Cambios sin subir, pero la nube ha cambiado mientras tanto: gana la nube y lo local queda como copia.
      await saveBackup(`sin-subir-${new Date().toISOString()}`, this.latest);
      this.adopt(remote, data, Number(data?.rev) || 0);
      this.cb.toast('Tu cuenta tenía cambios más nuevos y los he cargado. Lo que hiciste sin conexión queda como copia en este navegador.');
    } else {
      this.adopt(remote, data, Number(data?.rev) || 0);
    }
    this.cb.onStatus(this.meta.dirty ? 'guardando' : 'nube');
  }

  /** La nube está vacía: se suben los datos de este navegador, tras hacer copia de seguridad. */
  private async migrate(): Promise<void> {
    const s = this.latest;
    if (this.hadLocal) {
      this.cb.onStatus('guardando', 'Primera vez: haciendo copia de seguridad antes de subir tus datos…');
      await saveBackup(MIGRATION_COPY, s);
      try { await this.copyRef?.set({ ...plain(compact(s)), copiaDe: new Date().toISOString() }); } catch { /* sigue habiendo copia local */ }
      await exportJSON(s, `estudio-copia-antes-de-la-nube-${new Date().toISOString().slice(0, 10)}.json`);
    }
    this.meta = { ...this.meta, dirty: true, seen: null };
    await this.flush();
    if (!this.meta.dirty) this.cb.toast(this.hadLocal ? 'Tus datos ya están guardados en tu cuenta de Claude (con copia de seguridad).' : 'Plan guardado en tu cuenta de Claude.');
  }

  // ---- cambios que llegan de fuera ----
  private remote(snap: Snap): void {
    if (!snap.exists) return; // si alguien borra el documento, el próximo guardado lo vuelve a crear
    const data = snap.data();
    const c = canon(data);
    if (c === this.meta.seen) return; // es nuestro propio guardado
    if (this.pushing || this.meta.dirty) return; // flush() lo verá antes de guardar
    const remote = fromCloud(data);
    if (!remote) { this.badFormat(); return; }
    this.adopt(remote, data, Number(data?.rev) || 0);
    this.cb.toast('Plan actualizado desde tu cuenta.');
  }

  /** Al volver a la app: sube lo pendiente o mira si hay algo nuevo. */
  private async check(): Promise<void> {
    if (!this.ref || !this.ready) return;
    if (this.meta.dirty) { await this.flush(); return; }
    try {
      const snap = await withTimeout(this.ref.get(), 15_000);
      this.remote(snap);
      this.cb.onStatus('nube');
    } catch { /* sin red: ya se intentará */ }
  }

  private adopt(s: AppState, data: unknown, rev: number): void {
    this.meta = { dirty: false, seen: canon(data), rev };
    void saveMeta(this.meta);
    void saveState(s);
    if (canon(s) !== canon(this.latest)) { this.latest = s; this.cb.onRemote(s); }
  }

  private badFormat(): void {
    this.cb.onStatus('error', 'El documento de tu cuenta no tiene el formato esperado. No lo toco: sigo con la copia de este navegador.');
  }

  // ---- subida ----
  async flush(): Promise<void> {
    if (!this.ref || !this.meta.dirty) return;
    if (this.pushing) { this.again = true; return; }
    this.pushing = true;
    this.cb.onStatus('guardando');
    try {
      const startEdits = this.edits;
      const cur = await withTimeout(this.ref.get(), 15_000);
      const data = cur.exists ? cur.data() : undefined;
      const c = cur.exists ? canon(data) : null;
      if (c !== null && c !== this.meta.seen) {
        // Alguien (Claude u otro dispositivo) ha cambiado el plan desde la última vez: no se pisa.
        const remote = fromCloud(data);
        if (!remote) { this.badFormat(); return; }
        await saveBackup(`antes-de-cargar-${new Date().toISOString()}`, this.latest);
        this.adopt(remote, data, Number(data?.rev) || 0);
        this.edits = 0;
        this.cb.toast('El plan había cambiado en tu cuenta (quizá lo editó Claude) y he cargado esa versión. Si falta tu último cambio, repítelo.');
        this.cb.onStatus('nube');
        return;
      }
      const rev = (cur.exists ? Number(data?.rev) || 0 : this.meta.rev) + 1;
      const doc = toCloud(this.latest, rev);
      await withTimeout(this.ref.set(doc as unknown as Record<string, unknown>), 20_000);
      this.meta = { dirty: this.edits !== startEdits, seen: canon(doc), rev };
      await saveMeta(this.meta);
      this.cb.onStatus(this.meta.dirty ? 'guardando' : 'nube');
      if (this.meta.dirty) this.again = true;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'quota_exceeded' || code === 'invalid_argument') {
        this.cb.onStatus('error', 'Tu cuenta no ha aceptado el guardado. Los datos siguen en este navegador.');
      } else {
        this.cb.onStatus('sin-conexion', 'Sin conexión: guardado en este dispositivo. Se subirá solo.');
      }
    } finally {
      this.pushing = false;
      if (this.again) { this.again = false; window.setTimeout(() => void this.flush(), 300); }
    }
  }
}
