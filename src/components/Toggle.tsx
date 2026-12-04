interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  /** Id på elementet som beskriver bryteren (aria-describedby). */
  describedBy?: string;
}

/** Bryter med role=switch for tilgjengelighet. */
export function Toggle({ checked, onChange, label, disabled = false, describedBy }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={(event) => {
        // Bryteren skal kunne ligge i en klikkbar rad uten dobbel-toggling.
        event.stopPropagation();
        onChange(!checked);
      }}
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
