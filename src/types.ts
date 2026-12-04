/** Felles datamodell for Focusly. */

export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type Theme = 'light' | 'dark';
export type SoundId = 'rain' | 'cafe' | 'waves' | 'brown';

/** Én fullført (eller delvis fullført) fokusøkt. Pauser logges aldri. */
export interface FocusSession {
  id: string;
  /** yyyy-MM-dd (lokal dato for økten) */
  date: string;
  /** epoch ms */
  startedAt: number;
  /** epoch ms */
  endedAt: number;
  durationSeconds: number;
  taskId?: string;
  type: 'focus';
}

export interface Task {
  id: string;
  title: string;
  done: boolean;
  estimatedPomodoros?: number;
  order: number;
  createdAt: number;
}

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  dailyGoalHours: number;
  theme: Theme;
  /** id fra BACKGROUNDS, eller 'solid:<css-farge>' */
  background: string;
  masterVolume: number;
  soundVolumes: Record<SoundId, number>;
  notificationsEnabled: boolean;
}
