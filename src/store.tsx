import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, Plan } from './planner/types';
import { generatePlan } from './planner/planner';
import { todayLocal } from './planner/dates';
import { loadState, saveState } from './db';

interface Store {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  replace: (s: AppState) => void;
  plan: Plan;
  today: string;
  toast: (msg: string) => void;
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
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => { loadState().then(setState); }, []);
  // Si la app se queda abierta de un día para otro
  useEffect(() => {
    const id = window.setInterval(() => setToday(currentDay()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = fn(prev);
      saveState(next);
      return next;
    });
  }, []);
  const replace = useCallback((s: AppState) => { setState(s); saveState(s); }, []);
  const toast = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3500);
  }, []);

  const plan = useMemo(() => (state ? generatePlan(state, today) : null), [state, today]);
  if (!state || !plan) return <div className="p-8 text-xl">Cargando…</div>;
  return (
    <Ctx.Provider value={{ state, update, replace, plan, today, toast }}>
      {children}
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
