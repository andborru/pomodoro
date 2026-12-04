import { useSettingsStore } from '../store/useSettingsStore';
import { backgroundById } from '../lib/backgrounds';

/** Fullskjermsbakgrunn: SVG-scene eller ensfarget fyll. */
export function BackgroundLayer() {
  const background = useSettingsStore((s) => s.settings.background);
  const theme = useSettingsStore((s) => s.settings.theme);
  const def = backgroundById(background);

  return (
    <div className="fixed inset-0 z-0" aria-hidden="true">
      {def.kind === 'image' && def.src != null ? (
        <img
          src={def.src}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="h-full w-full" style={{ backgroundColor: def.color }} />
      )}
      {/* Svak mørklegging i mørk modus for bedre lesbarhet av glasspanelene. */}
      {theme === 'dark' && def.kind === 'image' && <div className="absolute inset-0 bg-slate-950/25" />}
    </div>
  );
}
