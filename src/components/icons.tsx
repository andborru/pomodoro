/**
 * Focuslys eget ikonsett – små, enkle SVG-er tegnet fra bunnen av.
 * Ikke importert fra noen ikonpakke.
 */
import type { SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7.5 5.2v13.6L19 12z" fill="currentColor" stroke="none" />
  </Svg>
);

export const PauseIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" />
    <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const ResetIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.6 9A8 8 0 1 1 4 12" />
    <path d="M4.2 4.5V9h4.5" />
  </Svg>
);

export const SkipIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 5.5v13l9.5-6.5z" fill="currentColor" stroke="none" />
    <path d="M18 5.5v13" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const MinusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 7h15M9.5 7V4.8h5V7M6.8 7l.9 12.2h8.6L17.2 7M10 10.5v5.5M14 10.5v5.5" />
  </Svg>
);

export const PencilIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16.8 3.8l3.4 3.4L8 19.4l-4.6 1.2 1.2-4.6z" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const SlidersIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7.5h16M4 16.5h16" />
    <circle cx="10" cy="7.5" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="16.5" r="2.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const ChartIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 20V4M4.5 20h15" />
    <path d="M8.5 16v-4M13 16V8.5M17.5 16v-6" />
  </Svg>
);

export const TasksIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 6.5l2 2 3.5-3.5M4.5 17l2 2 3.5-3.5M13 7h6.5M13 17.5h6.5" />
  </Svg>
);

export const SpeakerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.5v5h3.5l5 4v-13l-5 4z" />
    <path d="M16.5 8.8a4.5 4.5 0 0 1 0 6.4M19 6.5a8 8 0 0 1 0 11" />
  </Svg>
);

export const ImageIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="9" cy="9.5" r="1.6" />
    <path d="M3.5 16.5l5-4.5 4 3.5 3.5-3 4.5 4" />
  </Svg>
);

export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
  </Svg>
);

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
  </Svg>
);

export const MaximizeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 4.5H5.5A1.5 1.5 0 0 0 4 6v2M16 4.5h2.5A1.5 1.5 0 0 1 20 6v2M8 19.5H5.5A1.5 1.5 0 0 1 4 18v-2M16 19.5h2.5a1.5 1.5 0 0 0 1.5-1.5v-2" />
  </Svg>
);

export const ZenIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
  </Svg>
);

export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v10M8 10.5l4 4 4-4M4.5 19.5h15" />
  </Svg>
);

export const UploadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 15V5M8 8.5l4-4 4 4M4.5 19.5h15" />
  </Svg>
);

export const GripIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9.5" cy="6" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="9.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="9.5" cy="18" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="6" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="18" r="1.3" fill="currentColor" stroke="none" />
  </Svg>
);

export const FlameIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5c2 3 5.5 4.8 5.5 9a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2.2-5 .3 1.2 1 2 2 2.3-.3-2.5.6-5 1.3-6.3z" />
  </Svg>
);

export const ClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2.5" />
  </Svg>
);

export const TargetIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const RainSoundIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 13.5a4.5 4.5 0 0 1 .6-9 5.5 5.5 0 0 1 10.5 1.6 3.5 3.5 0 0 1 .4 7h-2" />
    <path d="M8 16.5l-1 4M12 16.5l-1 4M16 16.5l-1 4" />
  </Svg>
);

export const CafeSoundIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 8.5h11v6a4.5 4.5 0 0 1-9 0zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16M7.5 3.5v2.5M11.5 3.5v2.5" />
    <path d="M4.5 21.5h12" />
  </Svg>
);

export const WavesSoundIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9c2 0 2.5-1.5 4.5-1.5S10 9 12 9s2.5-1.5 4.5-1.5S19.5 9 21.5 9M3 14.5c2 0 2.5-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5M3 20c2 0 2.5-1.5 4.5-1.5S10 20 12 20s2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5" />
  </Svg>
);

export const NoiseSoundIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12h1.5l1.5-5 2 10 2-13 2 16 2-11 2 6 1.5-3H21" />
  </Svg>
);

export const ArrowUpIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19 12H5M10.5 6.5 5 12l5.5 5.5" />
  </Svg>
);

export const ArrowDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Svg>
);

export const PomodoroIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="13" r="7.5" />
    <path d="M12 5.5V3.5M12 13h4" />
  </Svg>
);

export const LogoutIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H14" />
    <path d="M10 12h10M16.5 8.5 20 12l-3.5 3.5" />
  </Svg>
);

export const FocuslyLogo = ({ size = 26, ...rest }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" {...rest}>
    <defs>
      <linearGradient id="focusly-mark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#818cf8" />
        <stop offset="1" stopColor="#c084fc" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="url(#focusly-mark)" />
    <circle cx="32" cy="34" r="14" fill="none" stroke="#fff" strokeWidth="5" />
    <circle cx="32" cy="34" r="4" fill="#fff" />
  </svg>
);
