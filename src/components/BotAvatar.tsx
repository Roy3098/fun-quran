import { useEffect, useState } from 'react';
import { useAvatarPhoto } from '../lib/avatars';
import { BOT_COLORS } from '../lib/progress';

interface BotAvatarProps {
  colorIndex: number;
  hatIndex: number;
  charIndex?: number;
  photoUrl?: string | null;
  uid?: string | null;
  size?: number;
  className?: string;
  alt?: string;
}

function renderAccessory(hatIndex: number, accentColor: string) {
  switch (hatIndex) {
    case 1:
      // Peci Putih
      return (
        <path
          d="M22 25q0-12 18-12t18 12z"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
      );
    case 2:
      // Kopiah
      return (
        <>
          <path d="M23 26l2-13h30l2 13z" fill="#1E293B" />
          <rect x="23" y="23.5" width="34" height="2.5" rx="1" fill="#334155" />
        </>
      );
    case 3:
      // Topi Santai
      return (
        <>
          <path d="M20 26q2-14 20-14t20 14z" fill="#E11D48" />
          <rect x="38" y="23" width="26" height="5" rx="2.5" fill="#9F1239" />
        </>
      );
    case 4:
      // Koboi
      return (
        <>
          <ellipse cx="40" cy="24.5" rx="31" ry="5" fill="#8A5A2B" />
          <path d="M26 24.5q2-16 14-16t14 16z" fill="#A8703A" />
          <rect x="26.5" y="21" width="27" height="3" rx="1.5" fill="#6D411D" />
        </>
      );
    case 5:
      // Bucket
      return (
        <>
          <path d="M18 26l6-14h32l6 14z" fill="#E9D8A6" />
          <rect x="16" y="24" width="48" height="5" rx="2.5" fill="#CDB878" />
        </>
      );
    case 6:
      // Mahkota
      return (
        <>
          <path
            d="M21 26l3-15 9 8 7-11 7 11 9-8 3 15z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="20" r="2.2" fill="#EF4444" />
          <circle cx="30" cy="22" r="1.8" fill="#3B82F6" />
          <circle cx="50" cy="22" r="1.8" fill="#10B981" />
        </>
      );
    case 7:
      // Sorban
      return (
        <>
          <path d="M19 27c0-11 9-18 21-18s21 7 21 18z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <path d="M20 24c6-5 34-5 40 0" fill="none" stroke="#E2E8F0" strokeWidth="2.5" />
          <rect x="21" y="22.5" width="38" height="4.5" rx="2.2" fill="#F59E0B" opacity="0.88" />
          <circle cx="40" cy="18" r="2.4" fill="#F59E0B" />
        </>
      );
    case 8:
      // Hijab / Kerudung
      return (
        <>
          <path
            d="M13 46c0-17 11-28 27-28s27 11 27 28c0 10-4 20-10 24H23c-6-4-10-14-10-24z"
            fill={accentColor}
            opacity="0.22"
          />
          <path
            d="M15 44c0-15 11-25 25-25s25 10 25 25v18c0 5-5 8-10 8h-3c2-6 3-13 3-21 0-12-6-18-15-18s-15 6-15 18c0 8 1 15 3 21h-3c-5 0-10-3-10-8z"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
        </>
      );
    case 9:
      // Kacamata Pintar
      return (
        <g>
          <rect
            x="22"
            y="36"
            width="15"
            height="12"
            rx="4"
            fill="#38BDF8"
            fillOpacity="0.22"
            stroke="#0F172A"
            strokeWidth="2.3"
          />
          <rect
            x="43"
            y="36"
            width="15"
            height="12"
            rx="4"
            fill="#38BDF8"
            fillOpacity="0.22"
            stroke="#0F172A"
            strokeWidth="2.3"
          />
          <path d="M37 41h6" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M16 40l6 1M58 41l6-1" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 10:
      // Topi Wisuda
      return (
        <>
          <rect x="25" y="19" width="30" height="7" rx="2" fill="#1E293B" />
          <polygon points="40,7 64,17 40,24 16,17" fill="#0F172A" />
          <path d="M58 19v11" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="58" cy="31" r="2.3" fill="#FACC15" />
        </>
      );
    case 11:
      // Baret
      return (
        <>
          <ellipse
            cx="41"
            cy="19"
            rx="22"
            ry="8"
            transform="rotate(-8 41 19)"
            fill="#7C3AED"
          />
          <path d="M39 9l2 5" stroke="#5B21B6" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="22" y="23" width="36" height="3.5" rx="1.75" fill="#4C1D95" />
        </>
      );
    default:
      return null;
  }
}

function renderCharacter(charIndex: number, color: string) {
  switch (charIndex) {
    case 1:
      // Kucing Santri
      return (
        <>
          <polygon points="18,32 18,15 33,24" fill={color} />
          <polygon points="62,32 62,15 47,24" fill={color} />
          <polygon points="21,29 21,19 30,24" fill="#FDA4AF" />
          <polygon points="59,29 59,19 50,24" fill="#FDA4AF" />
          <circle cx="40" cy="46" r="24" fill={color} />
          <ellipse cx="40" cy="52" rx="14" ry="10" fill="#FFF7ED" />
          <circle cx="31" cy="42" r="4.2" fill="#1E293B" />
          <circle cx="49" cy="42" r="4.2" fill="#1E293B" />
          <circle cx="32.4" cy="40.5" r="1.4" fill="#FFFFFF" />
          <circle cx="50.4" cy="40.5" r="1.4" fill="#FFFFFF" />
          <polygon points="37,48 43,48 40,51.5" fill="#FB7185" />
          <path d="M35 54q5 4 10 0" fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <path d="M17 48l9 1M17 53l9-1M63 48l-9 1M63 53l-9-1" stroke="#FFF1F2" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 2:
      // Burung Hantu
      return (
        <>
          <polygon points="18,28 21,16 31,24" fill={color} />
          <polygon points="62,28 59,16 49,24" fill={color} />
          <rect x="16" y="23" width="48" height="46" rx="22" fill={color} />
          <ellipse cx="40" cy="59" rx="14" ry="8" fill="#FEF3C7" opacity="0.9" />
          <circle cx="31" cy="42" r="9.5" fill="#FFFFFF" />
          <circle cx="49" cy="42" r="9.5" fill="#FFFFFF" />
          <circle cx="32" cy="42" r="4.6" fill="#1E293B" />
          <circle cx="48" cy="42" r="4.6" fill="#1E293B" />
          <circle cx="33.5" cy="40.2" r="1.5" fill="#FFFFFF" />
          <circle cx="49.5" cy="40.2" r="1.5" fill="#FFFFFF" />
          <polygon points="36.5,47 43.5,47 40,53" fill="#F59E0B" />
        </>
      );
    case 3:
      // Panda
      return (
        <>
          <circle cx="21" cy="26" r="8" fill={color} />
          <circle cx="59" cy="26" r="8" fill={color} />
          <circle cx="40" cy="46" r="24" fill="#F8FAFC" stroke={color} strokeWidth="3.5" />
          <ellipse cx="30" cy="43" rx="6.5" ry="7.8" transform="rotate(-14 30 43)" fill="#1E293B" />
          <ellipse cx="50" cy="43" rx="6.5" ry="7.8" transform="rotate(14 50 43)" fill="#1E293B" />
          <circle cx="31" cy="42" r="2.6" fill="#FFFFFF" />
          <circle cx="49" cy="42" r="2.6" fill="#FFFFFF" />
          <circle cx="31.5" cy="42" r="1.2" fill="#0F172A" />
          <circle cx="48.5" cy="42" r="1.2" fill="#0F172A" />
          <ellipse cx="40" cy="50.5" rx="3.4" ry="2.2" fill="#1E293B" />
          <path d="M35 55q5 4 10 0" fill="none" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 4:
      // Singa Cilik
      return (
        <>
          <circle cx="40" cy="46" r="27" fill={color} />
          <circle cx="20" cy="29" r="6" fill={color} />
          <circle cx="60" cy="29" r="6" fill={color} />
          <circle cx="40" cy="47" r="19" fill="#FDE68A" />
          <circle cx="33" cy="43" r="3.4" fill="#1E293B" />
          <circle cx="47" cy="43" r="3.4" fill="#1E293B" />
          <circle cx="34" cy="41.8" r="1.2" fill="#FFFFFF" />
          <circle cx="48" cy="41.8" r="1.2" fill="#FFFFFF" />
          <polygon points="36.5,49 43.5,49 40,52.5" fill="#B45309" />
          <path d="M35 55.5q5 3.5 10 0" fill="none" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 5:
      // Kelinci Ramah
      return (
        <>
          <ellipse cx="28" cy="20" rx="6" ry="15" transform="rotate(-10 28 20)" fill={color} />
          <ellipse cx="52" cy="20" rx="6" ry="15" transform="rotate(10 52 20)" fill={color} />
          <ellipse cx="28" cy="21" rx="3" ry="10" transform="rotate(-10 28 21)" fill="#FECDD3" />
          <ellipse cx="52" cy="21" rx="3" ry="10" transform="rotate(10 52 21)" fill="#FECDD3" />
          <circle cx="40" cy="47" r="22.5" fill={color} />
          <ellipse cx="40" cy="54" rx="12" ry="8.5" fill="#FFF1F2" />
          <circle cx="32" cy="43" r="3.6" fill="#1E293B" />
          <circle cx="48" cy="43" r="3.6" fill="#1E293B" />
          <circle cx="33.2" cy="41.8" r="1.2" fill="#FFFFFF" />
          <circle cx="49.2" cy="41.8" r="1.2" fill="#FFFFFF" />
          <circle cx="25" cy="50" r="3.2" fill="#FDA4AF" opacity="0.7" />
          <circle cx="55" cy="50" r="3.2" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="40" cy="49.5" rx="2.8" ry="2" fill="#FB7185" />
          <path d="M36 54.5q4 3 8 0" fill="none" stroke="#334155" strokeWidth="1.9" strokeLinecap="round" />
        </>
      );
    case 6:
      // Rubah Pintar
      return (
        <>
          <polygon points="17,34 20,14 34,25" fill={color} />
          <polygon points="63,34 60,14 46,25" fill={color} />
          <circle cx="40" cy="46" r="23.5" fill={color} />
          <path d="M18 48q11-5 22 9q11-14 22-9q-2 19-22 21q-20-2-22-21z" fill="#FFF7ED" />
          <circle cx="31" cy="42" r="3.6" fill="#1E293B" />
          <circle cx="49" cy="42" r="3.6" fill="#1E293B" />
          <circle cx="32.2" cy="40.8" r="1.2" fill="#FFFFFF" />
          <circle cx="50.2" cy="40.8" r="1.2" fill="#FFFFFF" />
          <circle cx="40" cy="51.5" r="2.8" fill="#1E293B" />
          <path d="M36 56q4 3 8 0" fill="none" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 7:
      // Astronot
      return (
        <>
          <circle cx="40" cy="45" r="25.5" fill="#F1F5F9" stroke={color} strokeWidth="3.5" />
          <rect x="20" y="30" width="40" height="28" rx="14" fill="#0F172A" />
          <path d="M25 36q4-3 10-3" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <circle cx="32" cy="43" r="3.4" fill="#9FE6FF" />
          <circle cx="48" cy="43" r="3.4" fill="#9FE6FF" />
          <path d="M35 50q5 3.5 10 0" fill="none" stroke="#9FE6FF" strokeWidth="2.1" strokeLinecap="round" />
        </>
      );
    case 8:
      // Koala Tenang
      return (
        <>
          <circle cx="17" cy="37" r="9.5" fill={color} />
          <circle cx="63" cy="37" r="9.5" fill={color} />
          <circle cx="17" cy="37" r="5.5" fill="#F1F5F9" />
          <circle cx="63" cy="37" r="5.5" fill="#F1F5F9" />
          <circle cx="40" cy="46" r="22.5" fill={color} />
          <circle cx="31" cy="43" r="3.5" fill="#1E293B" />
          <circle cx="49" cy="43" r="3.5" fill="#1E293B" />
          <circle cx="32.2" cy="41.8" r="1.2" fill="#FFFFFF" />
          <circle cx="50.2" cy="41.8" r="1.2" fill="#FFFFFF" />
          <ellipse cx="40" cy="49" rx="4.2" ry="6" fill="#1E293B" />
          <path d="M35 57.5q5 3 10 0" fill="none" stroke="#1E293B" strokeWidth="1.9" strokeLinecap="round" />
        </>
      );
    case 9:
      // Santri Ceria
      return (
        <>
          <circle cx="40" cy="46" r="24" fill={color} opacity="0.22" />
          <circle cx="40" cy="46" r="21" fill="#FDE2C4" stroke={color} strokeWidth="2.8" />
          <circle cx="32" cy="43" r="3.3" fill="#1E293B" />
          <circle cx="48" cy="43" r="3.3" fill="#1E293B" />
          <circle cx="33" cy="41.8" r="1.1" fill="#FFFFFF" />
          <circle cx="49" cy="41.8" r="1.1" fill="#FFFFFF" />
          <circle cx="26" cy="49.5" r="3" fill="#FCA5A5" opacity="0.65" />
          <circle cx="54" cy="49.5" r="3" fill="#FCA5A5" opacity="0.65" />
          <path d="M34 52q6 5 12 0" fill="none" stroke="#9A3412" strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    default:
      // 0: Robot Ceria
      return (
        <>
          <rect x="14" y="22" width="52" height="46" rx="18" fill={color} />
          <rect x="20" y="32" width="40" height="26" rx="12" fill="#1B1F3B" />
          <rect x="29" y="40" width="7" height="11" rx="3.5" fill="#9FE6FF" />
          <rect x="44" y="40" width="7" height="11" rx="3.5" fill="#9FE6FF" />
        </>
      );
  }
}

export function BotAvatar({
  colorIndex,
  hatIndex,
  charIndex = 0,
  photoUrl,
  uid,
  size = 64,
  className = '',
  alt = 'Foto profil',
}: BotAvatarProps) {
  const color = BOT_COLORS[colorIndex] ?? BOT_COLORS[0];
  const resolvedPhoto = useAvatarPhoto(uid, photoUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedPhoto]);

  if (resolvedPhoto && !imgFailed) {
    return (
      <img
        src={resolvedPhoto}
        alt={alt}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full border-2 border-white/85 bg-[var(--soft)] object-cover shadow-xs dark:border-white/25 ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 80 80"
      width={size}
      height={size}
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {hatIndex === 8 && renderAccessory(8, color)}
      {renderCharacter(charIndex, color)}
      {hatIndex === 8 && (
        <path
          d="M19 34c2-10 10-16 21-16s19 6 21 16c-6-5-13-7-21-7s-15 2-21 7z"
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth="1.3"
        />
      )}
      {hatIndex !== 8 && renderAccessory(hatIndex, color)}
    </svg>
  );
}
