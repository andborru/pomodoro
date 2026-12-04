import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Sikringsventil: uten denne skulle et ukasu feil i én komponent tomme
 * hele appen (og med mørkt fargetema står man igjen med en sort side).
 * Grensen viser en tydelig beskjed i stedet.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Focusly traff en uventet feil:', error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error != null) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-8 text-center text-slate-900 dark:bg-slate-950 dark:text-slate-100">
          <h1 className="text-2xl font-semibold">Oi – noe gikk galt</h1>
          <p className="max-w-md text-sm opacity-80">
            En uventet feil stoppet appen. Feilmeldingen var:
            <span className="mt-2 block break-words rounded-xl bg-slate-900/5 p-3 font-mono text-xs dark:bg-white/10">
              {this.state.error.message}
            </span>
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-indigo-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            Last inn på nytt
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
