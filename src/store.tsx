import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, Plan } from './planner/types';
import { generatePlan } from './planner/planner';
import { todayLocal } from './planner/dates';
import { loadLocal, saveState } from './db';
import { seedState } from './planner/seed';
import { Cloud, type SyncStatus } from './cloud';
import { DialogHost } from './dialog';

interface Store {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  replace: (s: AppState) => void;
  plan: Plan;
  today: string;
  toast: (msg: string) => void;
  /** Dónde se están guardando los datos (nube de Claude o solo este navegador). */
  sync: { status: SyncStatus; detail?: string };
}

const Ctx = createContext<Store | null>(null);

/** Hoy (se puede simular con ?hoy=AAAA-MM-DD para probar) */
function currentDay(): string {
  const q = new URLSearchParams(location.search).get('hoy');
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : todayLocal();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [today, setToday] = useState(currentDay);
  const [msg, setMsg] = useState<string | null>(null);
  const [sync, setSync] = useState<{ status: SyncStatus; detail?: string }>({ status: 'local' });
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<AppState | null>(null);
  const cloud = useRef<Cloud | null>(null);

  const toast = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 4500);
  }, []);

  // Arranque: primero la copia local (rápido); después, si estamos dentro de Claude, la nube.
  useEffect(() => {
    if (cloud.current) return; // StrictMode ejecuta los efectos dos veces en desarrollo
    const c = new Cloud(seedState(), {
      onRemote: (s) => { latest.current = s; setState(s); },
      onStatus: (status, detail) => setSync({ status, detail }),
      toast,
    });
    cloud.current = c;
    (async () => {
      const local = await loadLocal();
      const s = local ?? seedState();
      if (!local) await saveState(s);
      if (!latest.current) { latest.current = s; setState(s); c.changedQuiet(s); }
      await c.start(local !== null);
    })();
  }, [toast]);
  // Si la app se queda abierta de un día para otro
  useEffect(() => {
    const id = window.setInterval(() => setToday(currentDay()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const commit = useCallback((next: AppState) => {
    latest.current = next;
    setState(next);
    void saveState(next);
    cloud.current?.changed(next);
  }, []);
  const update = useCallback((fn: (s: AppState) => AppState) => {
    if (latest.current) commit(fn(latest.current));
  }, [commit]);
  const replace = useCallback((s: AppState) => commit(s), [commit]);

  const plan = useMemo(() => (state ? generatePlan(state, today) : null), [state, today]);
  if (!state || !plan) return <div className="p-8 text-xl">Cargando…</div>;
  return (
    <Ctx.Provider value={{ state, update, replace, plan, today, toast, sync }}>
      {children}
      <DialogHost />
      {msg && (
        <div className="fixed inset-x-0 bottom-24 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-slate-900 px-5 py-3 text-white shadow-lg">{msg}</div>
      )}
    </Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider no encontrado');
  return s;
}
