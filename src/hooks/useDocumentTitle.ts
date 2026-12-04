import { useEffect } from 'react';
import { MODE_LABELS } from '../store/useTimerStore';
import { useTimerStore } from '../store/useTimerStore';
import { formatClock } from '../lib/time';

const APP_TITLE = 'Focusly';

/** Viser gjenstående tid i fanetittelen, f.eks. "24:13 – Fokus". */
export function useDocumentTitle(): void {
  useEffect(() => {
    const update = (mode: string, status: string, ms: number): void => {
      const title =
        status === 'idle' ? APP_TITLE : `${formatClock(ms)} – ${MODE_LABELS[mode as keyof typeof MODE_LABELS]}`;
      if (document.title !== title) document.title = title;
    };

    update('focus', 'idle', 0);
    const unsubscribe = useTimerStore.subscribe((state) => {
      update(state.mode, state.status, state.remainingMs);
    });
    return unsubscribe;
  }, []);
}
