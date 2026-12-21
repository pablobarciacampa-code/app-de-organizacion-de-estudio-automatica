import { useEffect, useState } from 'react';
import Hoy from './views/Hoy';
import Semana from './views/Semana';
import Calendario from './views/Calendario';
import Asignaturas from './views/Asignaturas';
import Objetivos from './views/Objetivos';
import Progreso from './views/Progreso';
import Config from './views/Config';

const TABS = [
  { id: 'hoy', label: 'Hoy', mobile: 'Hoy', icon: '☀️', C: Hoy },
  { id: 'semana', label: 'Semana', mobile: 'Semana', icon: '🗓️', C: Semana },
  { id: 'calendario', label: 'Calendario', mobile: 'Mes', icon: '📅', C: Calendario },
  { id: 'asignaturas', label: 'Asignaturas', mobile: 'Materias', icon: '📚', C: Asignaturas },
  { id: 'objetivos', label: 'Objetivos', mobile: 'Metas', icon: '🎯', C: Objetivos },
  { id: 'progreso', label: 'Progreso', mobile: 'Progreso', icon: '📈', C: Progreso },
  { id: 'config', label: 'Configuración', mobile: 'Ajustes', icon: '⚙️', C: Config },
] as const;
type TabId = (typeof TABS)[number]['id'];

function fromHash(): TabId {
  const h = location.hash.slice(1);
  return (TABS.find((t) => t.id === h)?.id ?? 'hoy') as TabId;
}

export default function App() {
  const [tab, setTab] = useState<TabId>(fromHash);
  useEffect(() => {
    const on = () => setTab(fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (t: TabId) => { location.hash = t; setTab(t); window.scrollTo(0, 0); };
  const Current = TABS.find((t) => t.id === tab)!.C;

  return (
    <div className="min-h-screen pb-24 lg:pb-8">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#f7f5f0]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <h1 className="text-xl font-bold text-slate-800">Plan de estudio</h1>
          <nav className="hidden gap-1 lg:flex">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => go(t.id)}
                className={`rounded-xl px-3 py-2 ${tab === t.id ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-200'}`}>{t.label}</button>
            ))}
          </nav>
        </div>
      </header>
      <main className={`mx-auto px-4 py-4 ${tab === 'semana' ? 'max-w-7xl' : 'max-w-3xl'}`}>
        <Current />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => go(t.id)} className={`flex min-w-0 flex-col items-center py-2 text-[10px] tracking-tight ${tab === t.id ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
            <span className="text-xl" aria-hidden>{t.icon}</span><span className="w-full truncate text-center text-[11px] tracking-tight">{t.mobile}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
