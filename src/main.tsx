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
    window.dispatchEvent(new CustomEvent('stranded-boot-status', { detail: 'Restoring your expedition…' }));
    try { await prepareWorld(s.seed, s.settings.difficulty, s.chapter); }
    catch { /* Synchronous deterministic world remains available on browsers blocking workers. */ }
    // A reopened tab starts on the home page; Continue there resumes where the player left off.
    const now = useGame.getState();
    if (!now.debriefSeen) useGame.setState({ phase: 'title', resumePhase: now.phase });
  }
  createRoot(root).render(<StrictMode><App /></StrictMode>);
}
void boot().catch(() => window.dispatchEvent(new Event('stranded-boot-error')));
