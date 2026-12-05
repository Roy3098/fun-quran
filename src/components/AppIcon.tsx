import type { ReactNode } from 'react';

export type IconName =
  | 'home'
  | 'pad'
  | 'book'
  | 'user'
  | 'coin'
  | 'star'
  | 'star0'
  | 'star2'
  | 'heart'
  | 'heart0'
  | 'hbrk'
  | 'bulb'
  | 'spk'
  | 'mute'
  | 'fire'
  | 'sprout'
  | 'chick'
  | 'rocket'
  | 'medal'
  | 'crown'
  | 'bookg'
  | 'books'
  | 'moon'
  | 'sun'
  | 'mosque'
  | 'bolt'
  | 'burst'
  | 'shoot'
  | 'note'
  | 'trophy'
  | 'cal'
  | 'shield'
  | 'brain'
  | 'gem'
  | 'repeat'
  | 'target'
  | 'timer'
  | 'check'
  | 'circ'
  | 'yel'
  | 'dice'
  | 'eye'
  | 'eyeoff'
  | 'cross'
  | 'party'
  | 'chart'
  | 'play'
  | 'pause'
  | 'stop'
  | 'prev'
  | 'next'
  | 'sliders'
  | 'tafsir';

interface AppIconProps {
  name: IconName;
  size?: number | string;
  className?: string;
}

const ICONS: Record<IconName, ReactNode> = {
  star: <path d="M16 3l3.9 8.2 9 1.1-6.6 6.2 1.7 8.9L16 23l-8 4.4 1.7-8.9L3.1 12.3l9-1.1z" fill="#ffc83d" />,
  star0: <path d="M16 3l3.9 8.2 9 1.1-6.6 6.2 1.7 8.9L16 23l-8 4.4 1.7-8.9L3.1 12.3l9-1.1z" fill="#dfe4ec" />,
  star2: (
    <>
      <path d="M16 3l3.9 8.2 9 1.1-6.6 6.2 1.7 8.9L16 23l-8 4.4 1.7-8.9L3.1 12.3l9-1.1z" fill="#ffc83d" />
      <path d="M27 2v5M24.5 4.5h5" />
    </>
  ),
  heart: (
    <>
      <path d="M16 28S4 20.5 4 12.5C4 8 7.5 5.5 11 5.5c2.2 0 4 1.2 5 3 1-1.8 2.8-3 5-3 3.5 0 7 2.5 7 7C28 20.5 16 28 16 28z" fill="#ff4d6d" />
      <path d="M9 11c0-1.6 1-2.6 2.6-2.8" stroke="#fff" />
    </>
  ),
  heart0: <path d="M16 28S4 20.5 4 12.5C4 8 7.5 5.5 11 5.5c2.2 0 4 1.2 5 3 1-1.8 2.8-3 5-3 3.5 0 7 2.5 7 7C28 20.5 16 28 16 28z" fill="#c4cad6" />,
  hbrk: (
    <>
      <path d="M16 28S4 20.5 4 12.5C4 8 7.5 5.5 11 5.5c2.2 0 4 1.2 5 3 1-1.8 2.8-3 5-3 3.5 0 7 2.5 7 7C28 20.5 16 28 16 28z" fill="#ff4d6d" />
      <path d="M17 6l-3 6 4 3-3 8" stroke="#fff" />
    </>
  ),
  coin: (
    <>
      <circle cx="16" cy="16" r="12" fill="#ffc83d" />
      <circle cx="16" cy="16" r="8" fill="#ffe27a" />
      <path d="M16 11l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5-2.6-2.4 3.5-.4z" fill="#f2a900" stroke="none" />
    </>
  ),
  bulb: (
    <>
      <path d="M16 3a8.5 8.5 0 0 0-5 15.4V22h10v-3.6A8.5 8.5 0 0 0 16 3z" fill="#ffd84d" />
      <rect x="11.5" y="23.5" width="9" height="4.5" rx="2" fill="#9aa5b8" />
    </>
  ),
  spk: (
    <>
      <path d="M5 12h5l7-6v20l-7-6H5z" fill="#4aa3ff" />
      <path d="M21 11c2 2.5 2 7.5 0 10M24.5 7.5c4 4.5 4 12.5 0 17" />
    </>
  ),
  mute: (
    <>
      <path d="M5 12h5l7-6v20l-7-6H5z" fill="#9aa5b8" />
      <path d="M21 12l7 8M28 12l-7 8" />
    </>
  ),
  home: (
    <>
      <path d="M2.5 16L16 3.5 29.5 16z" fill="#ff5d5d" />
      <rect x="7" y="16" width="18" height="12" rx="1.5" fill="#ffe0b0" />
      <rect x="13.5" y="19" width="5" height="9" fill="#ff9f43" />
    </>
  ),
  pad: (
    <>
      <rect x="3" y="9" width="26" height="15" rx="7.5" fill="#7c5cff" />
      <path d="M10 13v7M6.5 16.5h7" stroke="#fff" />
      <circle cx="21.5" cy="15" r="1.8" fill="#ffd84d" />
      <circle cx="24.5" cy="19" r="1.8" fill="#ff6b6b" />
    </>
  ),
  book: (
    <>
      <path d="M16 8c-3-2.5-8-3-12-2v18c4-1 9-.5 12 2 3-2.5 8-3 12-2V6c-4-1-9-.5-12 2z" fill="#6ec1ff" />
      <path d="M16 8v18" />
    </>
  ),
  user: (
    <>
      <circle cx="16" cy="11" r="6" fill="#ffc9a0" />
      <path d="M4.5 28c1-7 6-9.5 11.5-9.5S26.5 21 27.5 28z" fill="#4aa3ff" />
    </>
  ),
  fire: (
    <>
      <path d="M16 2c1 5 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 2 4 3 4 1-4 0-8 1-12z" fill="#ff7a2f" />
      <path d="M16 17c3 3 5 4 5 7a5 5 0 0 1-10 0c0-3 3-4 5-7z" fill="#ffd84d" />
    </>
  ),
  sprout: (
    <>
      <path d="M16 29V15" />
      <path d="M16 18C16 11 11 8 5 9c0 6 4 9 11 9z" fill="#5ed36a" />
      <path d="M16 15c0-6 4-9 11-9 0 6-4 9-11 9z" fill="#3fb950" />
    </>
  ),
  chick: (
    <>
      <circle cx="16" cy="17" r="11" fill="#ffd84d" />
      <circle cx="12" cy="15" r="1.6" fill="#2b2a5a" />
      <circle cx="20" cy="15" r="1.6" fill="#2b2a5a" />
      <path d="M13.5 19l2.5 3 2.5-3z" fill="#ff8a3d" />
      <path d="M16 6c-1 2 0 3 1 3" />
    </>
  ),
  rocket: (
    <>
      <path d="M16 2c5 4 7 10 6 17H10C9 12 11 6 16 2z" fill="#eef2f9" />
      <circle cx="16" cy="12" r="2.8" fill="#4aa3ff" />
      <path d="M10 15l-5 6 5-1zM22 15l5 6-5-1z" fill="#ff6b6b" />
      <path d="M13 23h6l-3 7z" fill="#ffa63d" />
    </>
  ),
  medal: (
    <>
      <path d="M8 2h6l3 9-5 2zM24 2h-6l-3 9 5 2z" fill="#ff6b6b" />
      <circle cx="16" cy="20" r="9" fill="#ffc83d" />
      <path d="M16 15l1.4 3 3.2.4-2.4 2.2.6 3.2-2.8-1.6-2.8 1.6.6-3.2-2.4-2.2 3.2-.4z" fill="#fff3c4" stroke="none" />
    </>
  ),
  crown: (
    <>
      <path d="M3 24l2-14 7 7 4-10 4 10 7-7 2 14z" fill="#ffc83d" />
      <rect x="3" y="24" width="26" height="4" rx="1.5" fill="#f2a900" />
    </>
  ),
  bookg: (
    <>
      <rect x="6" y="3.5" width="20" height="25" rx="3" fill="#43c463" />
      <path d="M12 3.5v25M16 10h6M16 14h6" stroke="#fff" />
    </>
  ),
  books: (
    <>
      <rect x="3" y="10" width="7" height="18" rx="1.5" fill="#ff6b6b" />
      <rect x="11" y="5" width="7" height="23" rx="1.5" fill="#4aa3ff" />
      <rect x="19" y="9" width="9" height="19" rx="1.5" fill="#ffc83d" />
    </>
  ),
  moon: <path d="M22 3a13 13 0 1 0 7 22A11 11 0 0 1 22 3z" fill="#ffd84d" />,
  sun: (
    <>
      <circle cx="16" cy="16" r="7" fill="#ffd84d" />
      <path d="M16 2.5v3M16 26.5v3M2.5 16h3M26.5 16h3M6.5 6.5l2.1 2.1M23.4 23.4l2.1 2.1M25.5 6.5l-2.1 2.1M8.6 23.4l-2.1 2.1" stroke="#ff9f43" />
    </>
  ),
  mosque: (
    <>
      <path d="M9 28V19c0-4 3.5-6 7-10 3.5 4 7 6 7 10v9z" fill="#3fbfa8" />
      <rect x="2.5" y="12" width="5" height="16" rx="1.5" fill="#9ad9cf" />
      <rect x="24.5" y="12" width="5" height="16" rx="1.5" fill="#9ad9cf" />
      <path d="M16 3v6" />
    </>
  ),
  bolt: <path d="M19 2L6 18h8l-2 12 14-17h-8z" fill="#ffd84d" />,
  burst: (
    <>
      <path d="M16 2l3 7 7-3-3 7 7 3-7 3 3 7-7-3-3 7-3-7-7 3 3-7-7-3 7-3-3-7 7 3z" fill="#ff8a3d" />
      <circle cx="16" cy="16" r="4" fill="#ffd84d" stroke="none" />
    </>
  ),
  shoot: (
    <>
      <path d="M3 29l12-12M3 22l8-8" stroke="#7cc8ff" />
      <path d="M22 3l2.4 5 5.4.7-4 3.7 1 5.4L22 15l-4.8 2.8 1-5.4-4-3.7 5.4-.7z" fill="#ffc83d" />
    </>
  ),
  note: (
    <>
      <rect x="5" y="4" width="18" height="24" rx="2.5" fill="#fff" />
      <path d="M9 10h10M9 14h10M9 18h6" />
      <path d="M20 24l8-8 3 3-8 8-4 1z" fill="#ffc83d" />
    </>
  ),
  trophy: (
    <>
      <path d="M9 4h14v9a7 7 0 0 1-14 0z" fill="#ffc83d" />
      <path d="M9 7H4c0 5 2 7 5 7M23 7h5c0 5-2 7-5 7" />
      <rect x="13" y="20" width="6" height="4" fill="#f2a900" />
      <rect x="9" y="24" width="14" height="4" rx="1.5" fill="#ff9f43" />
    </>
  ),
  cal: (
    <>
      <rect x="4" y="6" width="24" height="22" rx="4" fill="#fff" />
      <path d="M4 11h24M10 3v5M22 3v5M10 17h3M15 17h3M20 17h3M10 22h3M15 22h3" />
      <path d="M5 9.5V8a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v1.5z" fill="#ff6b6b" stroke="none" />
    </>
  ),
  shield: (
    <>
      <path d="M16 3l11 4v8c0 7-5 11-11 14C10 26 5 22 5 15V7z" fill="#4aa3ff" />
      <path d="M16 10l1.7 3.6 3.8.5-2.8 2.6.8 3.8-3.5-2-3.5 2 .8-3.8-2.8-2.6 3.8-.5z" fill="#ffd84d" stroke="none" />
    </>
  ),
  brain: (
    <>
      <path d="M16 6c-2-3-8-2-9 3-3 1-3 6-1 8-1 4 2 8 6 7 1 2 3 2 4 1z" fill="#ff9ec7" />
      <path d="M16 6c2-3 8-2 9 3 3 1 3 6 1 8 1 4-2 8-6 7-1 2-3 2-4 1z" fill="#ffb8d6" />
    </>
  ),
  gem: (
    <>
      <path d="M8 5h16l6 8-14 17L2 13z" fill="#4dd0e1" />
      <path d="M2 13h28M11 5l5 8M21 5l-5 8M16 13v17" />
    </>
  ),
  repeat: (
    <>
      <path d="M6 14a10 10 0 0 1 17-5l3 3M26 18a10 10 0 0 1-17 5l-3-3" stroke="#43c463" strokeWidth="3.5" />
      <path d="M26 5v8h-8zM6 27v-8h8z" fill="#43c463" />
    </>
  ),
  target: (
    <>
      <circle cx="16" cy="16" r="12" fill="#ff6b6b" />
      <circle cx="16" cy="16" r="8" fill="#fff" />
      <circle cx="16" cy="16" r="4" fill="#ff6b6b" />
      <path d="M16 16L28 4" />
    </>
  ),
  timer: (
    <>
      <circle cx="16" cy="18" r="11" fill="#fff" />
      <path d="M16 18v-7M16 18l5 3" />
      <rect x="12" y="2" width="8" height="3.5" rx="1.5" fill="#4aa3ff" />
    </>
  ),
  check: (
    <>
      <rect x="3" y="3" width="26" height="26" rx="7" fill="#43c463" />
      <path d="M9 16.5l5 5 9-10" stroke="#fff" strokeWidth="3.5" />
    </>
  ),
  circ: <circle cx="16" cy="16" r="10" fill="#e6eaf1" />,
  yel: <circle cx="16" cy="16" r="10" fill="#ffd84d" />,
  dice: (
    <>
      <rect x="4" y="4" width="24" height="24" rx="6" fill="#fff" />
      <g fill="#2b2a5a" stroke="none">
        <circle cx="11" cy="11" r="2" />
        <circle cx="21" cy="11" r="2" />
        <circle cx="16" cy="16" r="2" />
        <circle cx="11" cy="21" r="2" />
        <circle cx="21" cy="21" r="2" />
      </g>
    </>
  ),
  eye: (
    <>
      <path d="M2 16c5-8 23-8 28 0-5 8-23 8-28 0z" fill="#fff" />
      <circle cx="16" cy="16" r="5" fill="#4aa3ff" />
      <circle cx="16" cy="16" r="2" fill="#2b2a5a" stroke="none" />
    </>
  ),
  eyeoff: (
    <>
      <path d="M2 16c5-8 23-8 28 0-5 8-23 8-28 0z" fill="#fff" />
      <circle cx="16" cy="16" r="5" fill="#9aa5b8" />
      <path d="M4 28L28 4" stroke="#ff6b6b" strokeWidth="3.5" />
    </>
  ),
  cross: (
    <>
      <circle cx="16" cy="16" r="12" fill="#ff6b6b" />
      <path d="M11 11l10 10M21 11L11 21" stroke="#fff" strokeWidth="3.5" />
    </>
  ),
  party: (
    <>
      <path d="M4 28l6-17 11 11z" fill="#ffc83d" />
      <path d="M14 6v3M24 10l-2 2M27 19h-3M19 3l1 3" stroke="#ff6b6b" />
      <circle cx="25" cy="5" r="1.5" fill="#4aa3ff" />
    </>
  ),
  chart: (
    <>
      <rect x="4" y="15" width="6" height="13" rx="1.5" fill="#4aa3ff" />
      <rect x="13" y="6" width="6" height="22" rx="1.5" fill="#43c463" />
      <rect x="22" y="11" width="6" height="17" rx="1.5" fill="#ffc83d" />
    </>
  ),
  play: (
    <>
      <circle cx="16" cy="16" r="12" fill="#4aa3ff" />
      <path d="M13 10.5l9 5.5-9 5.5z" fill="#fff" stroke="none" />
    </>
  ),
  pause: (
    <>
      <circle cx="16" cy="16" r="12" fill="#ff9f43" />
      <rect x="11.5" y="10.5" width="3.5" height="11" rx="1.2" fill="#fff" stroke="none" />
      <rect x="17" y="10.5" width="3.5" height="11" rx="1.2" fill="#fff" stroke="none" />
    </>
  ),
  stop: (
    <>
      <circle cx="16" cy="16" r="12" fill="#ff6b6b" />
      <rect x="11" y="11" width="10" height="10" rx="2" fill="#fff" stroke="none" />
    </>
  ),
  prev: (
    <>
      <rect x="7" y="9" width="3" height="14" rx="1.2" fill="#4aa3ff" />
      <path d="M23 9l-10 7 10 7z" fill="#4aa3ff" />
    </>
  ),
  next: (
    <>
      <rect x="22" y="9" width="3" height="14" rx="1.2" fill="#4aa3ff" />
      <path d="M9 9l10 7-10 7z" fill="#4aa3ff" />
    </>
  ),
  sliders: (
    <>
      <path d="M5 9h22M5 16h22M5 23h22" />
      <circle cx="11" cy="9" r="3" fill="#4aa3ff" />
      <circle cx="21" cy="16" r="3" fill="#43c463" />
      <circle cx="13" cy="23" r="3" fill="#ffc83d" />
    </>
  ),
  tafsir: (
    <>
      <rect x="5" y="4" width="22" height="24" rx="4" fill="#7c5cff" />
      <path d="M11 4v24" stroke="#fff" />
      <path d="M15 11h8M15 16h8M15 21h5" stroke="#ffd84d" />
    </>
  ),
};

export function AppIcon({ name, size = '1.15em', className = '' }: AppIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke="#2b2a5a"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      className={`inline-block shrink-0 align-[-0.18em] overflow-visible ${className}`}
    >
      {ICONS[name]}
    </svg>
  );
}
