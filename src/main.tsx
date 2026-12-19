import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { StoreProvider } from './store';

import { inClaude } from './claude';

// Dentro de Claude no hay service worker (el marco no lo permite); fuera, sí (app instalable y sin conexión).
if (!inClaude()) { try { registerSW({ immediate: true }); } catch { /* nada */ } }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </StrictMode>,
);
