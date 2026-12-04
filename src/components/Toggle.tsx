interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

/** Bryter med role=switch for tilgjengelighet. */
export function Toggle({ checked, onChange, label, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
        checked ? 'bg-indigo-500' : 'bg-slate-400/50 dark:bg-slate-600/60'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span
        className="block rounded-full bg-white shadow transition-transform"
        style={{
          height: 18,
          width: 18,
          transform: checked ? 'translateX(24px)' : 'translateX(4px)',
        }}
      />
    </button>
  );
}
