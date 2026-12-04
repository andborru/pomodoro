import { useEffect, type ReactElement } from 'react';
import { Modal } from './Modal';
import { Toggle } from './Toggle';
import { ambientAudio, SOUND_IDS, SOUND_META } from '../lib/audio';
import { useUiStore } from '../store/useUiStore';
import { useSettingsStore } from '../store/useSettingsStore';
import type { SoundId } from '../types';
import { CafeSoundIcon, NoiseSoundIcon, RainSoundIcon, WavesSoundIcon } from './icons';

const SOUND_ICONS: Record<SoundId, (props: { size?: number }) => ReactElement> = {
  rain: RainSoundIcon,
  cafe: CafeSoundIcon,
  waves: WavesSoundIcon,
  brown: NoiseSoundIcon,
};

/** Mikser for ambient-lyd: flere lyder samtidig, volum per lyd. */
export function SoundMixer() {
  const modal = useUiStore((s) => s.modal);
  const closeModal = useUiStore((s) => s.closeModal);
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);

  const open = modal === 'sounds';

  // Hold master- og kanalvolum i synk med innstillingene mens panelet er åpent.
  useEffect(() => {
    if (!open) return;
    ambientAudio.setMasterVolume(settings.masterVolume);
    for (const id of SOUND_IDS) ambientAudio.setSound(id, settings.soundVolumes[id]);
  }, [open, settings.masterVolume, settings.soundVolumes]);

  const setSoundVolume = (id: SoundId, volume: number): void => {
    if (volume > 0) ambientAudio.unlock();
    ambientAudio.setMasterVolume(settings.masterVolume);
    ambientAudio.setSound(id, volume);
    update({ soundVolumes: { ...settings.soundVolumes, [id]: volume } });
  };

  return (
    <Modal open={open} title="Lydmikser" onClose={closeModal}>
      <div className="flex flex-col gap-5">
        <label className="block">
          <span className="mb-2 flex items-center justify-between text-sm font-medium">
            Master­volum
            <span className="tabular-nums opacity-70">{Math.round(settings.masterVolume * 100)} %</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.masterVolume * 100)}
            onChange={(event) => {
              const master = Number(event.target.value) / 100;
              ambientAudio.unlock();
              ambientAudio.setMasterVolume(master);
              update({ masterVolume: master });
            }}
            className="w-full accent-indigo-400"
          />
        </label>

        <ul className="flex flex-col gap-2" aria-label="Ambient-lyder">
          {SOUND_IDS.map((id) => {
            const volume = settings.soundVolumes[id];
            const Icon = SOUND_ICONS[id];
            return (
              <li key={id} className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 dark:bg-slate-950/25">
                <Icon size={22} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{SOUND_META[id].name}</p>
                  <p className="text-xs opacity-60">{SOUND_META[id].hint}</p>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(volume * 100)}
                  onChange={(event) => setSoundVolume(id, Number(event.target.value) / 100)}
                  aria-label={`${SOUND_META[id].name} – volum`}
                  className="w-24 accent-indigo-400 sm:w-32"
                />
                <Toggle
                  checked={volume > 0}
                  onChange={(checked) => setSoundVolume(id, checked ? 0.6 : 0)}
                  label={`${SOUND_META[id].name} av/på`}
                />
              </li>
            );
          })}
        </ul>

        <p className="text-xs opacity-60">
          Alle lydene genereres i sanntid i nettleseren – de kan blandes fritt og er helt
          royalty-frie.
        </p>
      </div>
    </Modal>
  );
}
