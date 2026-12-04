import { useEffect } from 'react';
import { useTimerStore } from '../store/useTimerStore';

/**
 * Timerens "motor": kjører en lett tikksløyfe som oppdaterer visning og
 * fullfører økter. Siden all tid regnes ut fra tidsstempler, er det greit
 * at nettleseren strupeler intervallet i bakgrunnsfaner – `visibilitychange`
 * og `focus` fanger opp igjen momentant når fanen kommer tilbake.
 */
export function useTimerEngine(): void {
  useEffect(() => {
    const store = useTimerStore.getState();
    store.recover();
    store.syncIdle();

    const tick = (): void => {
      useTimerStore.getState().tick();
    };

    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    tick();

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
}
