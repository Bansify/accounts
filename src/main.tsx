import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastHost } from './components/ToastHost.tsx';
import { primeSession } from './lib/session.ts';
import './styles/index.css';
import { App } from './App.tsx';

if (/^(\/|(\/u\/\d+)?\/me\/?)$/i.test(window.location.pathname)) {
  primeSession();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ToastHost />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
