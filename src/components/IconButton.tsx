import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Tilgjengelig navn (aria-label + tittel). */
  label: string;
  active?: boolean;
  children: ReactNode;
}

/** Rund ikonknapp med synlig fokusmarkering. */
export function IconButton({ label, active = false, children, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active || undefined}
      title={label}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/25 active:bg-white/35 dark:hover:bg-white/10 ${
        active ? 'bg-white/25 dark:bg-white/10' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
