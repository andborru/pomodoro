/** Bakgrunner: egene SVG-scener + ensfargede alternativer. */

export interface BackgroundDef {
  id: string;
  name: string;
  kind: 'image' | 'solid';
  src?: string;
  color?: string;
}

export const SOLID_PREFIX = 'solid:';

export const SOLID_PRESETS: readonly string[] = [
  '#0f172a',
  '#1e293b',
  '#312e81',
  '#134e4a',
  '#3f3f46',
  '#78350f',
  '#f1f5f9',
] as const;

export const BACKGROUNDS: readonly BackgroundDef[] = [
  { id: 'forest', name: 'Morgenskog', kind: 'image', src: '/backgrounds/forest.svg' },
  { id: 'lake', name: 'Fjellvatn', kind: 'image', src: '/backgrounds/lake.svg' },
  { id: 'rain', name: 'Regnvær', kind: 'image', src: '/backgrounds/rain.svg' },
  { id: 'ocean', name: 'Havblikk', kind: 'image', src: '/backgrounds/ocean.svg' },
  { id: 'aurora', name: 'Nordlys', kind: 'image', src: '/backgrounds/aurora.svg' },
  { id: 'dunes', name: 'Ørkennatt', kind: 'image', src: '/backgrounds/dunes.svg' },
];

export function backgroundById(id: string): BackgroundDef {
  const found = BACKGROUNDS.find((b) => b.id === id);
  if (found != null) return found;
  if (id.startsWith(SOLID_PREFIX)) {
    return { id, name: 'Ensfarget', kind: 'solid', color: id.slice(SOLID_PREFIX.length) || '#0f172a' };
  }
  return BACKGROUNDS[0];
}
