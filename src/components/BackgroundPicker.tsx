import { useUiStore } from '../store/useUiStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BACKGROUNDS, SOLID_PREFIX, SOLID_PRESETS, backgroundById } from '../lib/backgrounds';
import { Modal } from './Modal';

/** Velg mellom egne bakgrunnsscener og ensfargede fyller. */
export function BackgroundPicker() {
  const modal = useUiStore((s) => s.modal);
  const closeModal = useUiStore((s) => s.closeModal);
  const background = useSettingsStore((s) => s.settings.background);
  const update = useSettingsStore((s) => s.update);

  const open = modal === 'backgrounds';
  const activeColor =
    background.startsWith(SOLID_PREFIX) ? background.slice(SOLID_PREFIX.length) : '#0f172a';

  return (
    <Modal open={open} title="Bakgrunn" onClose={closeModal} wide>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Bakgrunnsbilder">
        {BACKGROUNDS.map((def) => {
          const selected = background === def.id;
          return (
            <button
              key={def.id}
              type="button"
              aria-pressed={selected}
              onClick={() => update({ background: def.id })}
              className={`group overflow-hidden rounded-2xl text-left transition ${
                selected ? 'ring-2 ring-indigo-400' : 'hover:ring-2 hover:ring-white/40'
              }`}
            >
              <img
                src={def.src}
                alt={`${def.name} – forhåndsvisning`}
                className="h-24 w-full object-cover transition group-hover:scale-105 sm:h-28"
                loading="lazy"
              />
              <span className="flex items-center justify-between px-3 py-2 text-sm font-medium">
                {def.name}
                {selected && <span className="sr-only">(valgt)</span>}
              </span>
            </button>
          );
        })}
      </div>

      <h3 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wider opacity-70">
        Ensfarget bakgrunn
      </h3>
      <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Ensfargede farger">
        {SOLID_PRESETS.map((color) => {
          const id = `${SOLID_PREFIX}${color}`;
          const selected = backgroundById(background).id === id;
          return (
            <button
              key={color}
              type="button"
              aria-label={`Ensfarget bakgrunn ${color}${selected ? ' (valgt)' : ''}`}
              aria-pressed={selected}
              onClick={() => update({ background: id })}
              className={`h-10 w-10 rounded-full border border-white/30 transition ${
                selected ? 'ring-2 ring-indigo-400 ring-offset-2' : 'hover:scale-110'
              }`}
              style={{ backgroundColor: color }}
            />
          );
        })}
        <label className="ml-2 inline-flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="color"
            value={activeColor}
            onChange={(event) => update({ background: `${SOLID_PREFIX}${event.target.value}` })}
            className="h-9 w-9 cursor-pointer rounded-lg border border-white/30 bg-transparent p-0.5"
            aria-label="Velg egen farge"
          />
          <span className="opacity-70">Egen farge</span>
        </label>
      </div>
    </Modal>
  );
}
