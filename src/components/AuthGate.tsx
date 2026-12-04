import { useEffect, type ReactNode } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { LoginPage } from '../pages/LoginPage';

/**
 * Viser innloggingssiden til sesjonen er verifisert. Ved oppstart sjekkes
 * cookien mot serveren (init) før appen får lov å rendre beskyttet innhold.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const init = useAuthStore((s) => s.init);

  useEffect(() => {
    if (status === 'checking') void init();
  }, [status, init]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-full items-center justify-center" role="status" aria-label="Laster inn">
        <div className="flex flex-col items-center gap-3 opacity-70">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent" />
          <p className="text-sm">Laster inn …</p>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <LoginPage />;
  }

  return <>{children}</>;
}
