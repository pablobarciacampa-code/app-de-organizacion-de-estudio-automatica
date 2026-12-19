// Ventanas de confirmación y aviso dibujadas dentro de la app.
// Sustituyen a confirm() y alert(), que Claude bloquea dentro de sus apps (y que en móvil se ven pequeñas).
import { useEffect, useState } from 'react';
import { Btn } from './ui';

interface Req { message: string; ok: string; danger: boolean; onlyOk: boolean; resolve: (v: boolean) => void }

let open: ((r: Req) => void) | null = null;
const queue: Req[] = [];

function request(r: Omit<Req, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    const req = { ...r, resolve };
    if (open) open(req); else queue.push(req);
  });
}

/** Pregunta Sí/No. Devuelve true si se acepta. */
export const ask = (message: string, ok = 'Sí, seguir', danger = true) => request({ message, ok, danger, onlyOk: false });
/** Aviso con un solo botón. */
export const notify = (message: string) => request({ message, ok: 'Entendido', danger: false, onlyOk: true }).then(() => undefined);

export function DialogHost() {
  const [items, setItems] = useState<Req[]>([]);
  useEffect(() => {
    open = (r) => setItems((xs) => [...xs, r]);
    if (queue.length) setItems((xs) => [...xs, ...queue.splice(0)]);
    return () => { open = null; };
  }, []);
  const cur = items[0];
  if (!cur) return null;
  const close = (v: boolean) => { cur.resolve(v); setItems((xs) => xs.slice(1)); };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => close(false)}
      onKeyDown={(e) => { if (e.key === 'Escape') close(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="dlg-msg"
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <p id="dlg-msg" className="mb-5 text-lg">{cur.message}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {!cur.onlyOk && <Btn onClick={() => close(false)}>Cancelar</Btn>}
          <Btn autoFocus variant={cur.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{cur.ok}</Btn>
        </div>
      </div>
    </div>
  );
}
