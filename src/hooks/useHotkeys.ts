import { useEffect } from 'react';
import { useTimerStore } from '../store/useTimerStore';
import { useUiStore } from '../store/useUiStore';
import { toggleFullscreen } from '../lib/fullscreen';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Tastatursnarveier:
 *   Mellomrom – start/pause
 *   R – nullstill
 *   S – hopp over
 *   Z – zen-modus
 *   F – fullskjerm
 *   Esc – lukk modal / avslutt zen / tilbake fra statistikk
 */
export function useHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      const timer = useTimerStore.getState();
      const ui = useUiStore.getState();
      const key = event.key.toLowerCase();

      if (event.key === 'Escape') {
        if (ui.modal != null) ui.closeModal();
        else if (ui.zenMode) ui.setZen(false);
        else if (ui.page === 'stats') ui.setPage('main');
        return;
      }

      switch (key) {
        case ' ':
          event.preventDefault();
          if (timer.status === 'running') timer.pause();
          else timer.start();
          break;
        case 'r':
          timer.reset();
          break;
        case 's':
          timer.skip();
          break;
        case 'z':
          ui.toggleZen();
          break;
        case 'f':
          toggleFullscreen();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
