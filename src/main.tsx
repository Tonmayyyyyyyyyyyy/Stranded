import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import { useGame } from './game/store';
import { prepareWorld } from './game/world';
import './styles.css';

async function boot() {
  const root = document.getElementById('root')!;
  const s = useGame.getState();
  if (s.phase !== 'title') {
    const loading = document.createElement('p'); loading.className = 'charting'; loading.setAttribute('role', 'status'); loading.textContent = 'Restoring your expedition…'; root.appendChild(loading);
    try { await prepareWorld(s.seed, s.settings.difficulty, s.chapter); }
    catch { /* Synchronous deterministic world remains available on browsers blocking workers. */ }
    loading.remove();
  }
  createRoot(root).render(<StrictMode><App /></StrictMode>);
}
void boot();
