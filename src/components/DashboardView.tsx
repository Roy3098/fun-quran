import type { MushafIndex } from '../lib/mushaf';
import {
  DAILY_WORD_GOAL,
  formatIdNumber,
  getCurrentStreak,
  getDueReviewIds,
  getNextBadge,
  todayStr,
} from '../lib/progress';
import type { NavTab, PlayerState } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';

interface DashboardViewProps {
  index: MushafIndex;
  player: PlayerState;
  avatarUid?: string | null;
  onNavigateTab: (tab: NavTab) => void;
  onPlayFunUnit: (unitId: number) => void;
  onOpenHifdzUnit: (unitId: number) => void;
  onOpenGuide?: () => void;
}

export function DashboardView({
  index,
  player,
  avatarUid,
  onNavigateTab,
  onPlayFunUnit,
  onOpenHifdzUnit,
  onOpenGuide,
}: DashboardViewProps) {
  const todayWords = player.days[todayStr()] ?? 0;
  const dueIds = getDueReviewIds(player);
  const nextBadge = getNextBadge(player, index.allIds.length);
  const streak = getCurrentStreak(player);

  const rankLabel =
    player.pd >= 100
      ? 'Bintang Quran'
      : player.pd >= 40
        ? 'Juara'
        : player.pd >= 10
          ? 'Pelari Cepat'
          : player.pd >= 1
            ? 'Anak Rajin'
            : 'Pemula';

  const ringRadius = 34;
  const ringCirc = 2 * Math.PI * ringRadius;
  const progressRatio = Math.min(todayWords / DAILY_WORD_GOAL, 1);

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(Date.now() - (6 - i) * 864e5);
    const key = dt.toLocaleDateString('sv-SE');
    const active = (player.days[key] ?? 0) > 0;
    const label = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'][dt.getDay()];
    return { key, active, label };
  });

  const resumeFunUnit = player.cp && index.units[player.cp] ? index.units[player.cp] : null;
  const resumeHifdzUnit = player.hcp && index.units[player.hcp] ? index.units[player.hcp] : null;

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
      {/* Left Desktop Column: Hero + Resume + Due + Quick Shortcuts */}
      <div className="contents lg:order-1 lg:col-span-7 lg:flex lg:flex-col lg:gap-4">
        {/* Green Hero Greeting Card */}
        <section className="ac-hero order-1 flex items-center gap-3.5 lg:order-none lg:p-5">
          <div className="shrink-0">
            <BotAvatar
              charIndex={player.char}
              colorIndex={player.bot}
              hatIndex={player.hat}
              uid={avatarUid}
              size={86}
            />
          </div>
          <div className="min-w-0 flex-1">
            <small className="block text-sm font-bold opacity-90">Assalamu’alaikum,</small>
            <h1 className="truncate text-[28px] leading-[1.05] font-extrabold text-white lg:text-[32px]">
              {player.name ? player.name : 'Teman'}!
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-block rounded-full bg-white/25 px-3 py-0.5 text-xs font-extrabold sm:text-sm">
                {rankLabel}
              </span>
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/40 bg-white/20 px-2.5 py-0.5 text-xs font-extrabold text-white transition hover:bg-white/30"
                >
                  <AppIcon name="bulb" size={13} />
                  <span>Petunjuk</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Resume Fun / Hifdz buttons */}
        {(resumeFunUnit || resumeHifdzUnit) && (
          <div className="order-3 grid grid-cols-2 gap-2.5 lg:order-none lg:gap-3">
            {resumeFunUnit && (
              <button
                type="button"
                data-tour="dash-resume-fun"
                onClick={() => onPlayFunUnit(resumeFunUnit.id)}
                className={`ac-btn min-w-0 !px-3 !text-[16px] hover:-translate-y-0.5 sm:!text-[17px] ${!resumeHifdzUnit ? 'col-span-2' : ''}`}
              >
                <AppIcon name="pad" size={20} className="shrink-0" />
                <span className="truncate">Main {resumeFunUnit.t}</span>
              </button>
            )}
            {resumeHifdzUnit && (
              <button
                type="button"
                onClick={() => onOpenHifdzUnit(resumeHifdzUnit.id)}
                className={`ac-btn ac-btn--blue min-w-0 !px-3 !text-[16px] hover:-translate-y-0.5 sm:!text-[17px] ${!resumeFunUnit ? 'col-span-2' : ''}`}
              >
                <AppIcon name="book" size={20} className="shrink-0" />
                <span className="truncate">Hifdz {resumeHifdzUnit.t}</span>
              </button>
            )}
          </div>
        )}

        {/* Spaced-repetition due button */}
        {dueIds.length > 0 && (
          <button
            type="button"
            data-tour="dash-due"
            onClick={() => onOpenHifdzUnit(dueIds[0])}
            className="ac-btn ac-btn--orange order-4 w-full hover:-translate-y-0.5 lg:order-none"
          >
            <AppIcon name="repeat" size={20} />
            <span>{dueIds.length} halaman perlu diulang</span>
          </button>
        )}

        {/* Quick Shortcuts to Fun Quran, Hifdz & Mini Game */}
        <div data-tour="dash-shortcuts" className="order-7 grid grid-cols-3 gap-2 lg:order-none lg:gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('fun')}
            className="ac-btn flex-col !gap-1 !px-2 !py-2.5 !text-sm hover:-translate-y-0.5 sm:!text-base lg:min-h-[84px] lg:!py-3"
          >
            <AppIcon name="pad" size={22} />
            <span className="whitespace-nowrap">Fun Quran</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('hifdz')}
            className="ac-btn ac-btn--blue flex-col !gap-1 !px-2 !py-2.5 !text-sm hover:-translate-y-0.5 sm:!text-base lg:min-h-[84px] lg:!py-3"
          >
            <AppIcon name="book" size={22} />
            <span className="whitespace-nowrap">Hifdz</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('game')}
            className="ac-btn ac-btn--orange flex-col !gap-1 !px-2 !py-2.5 !text-sm hover:-translate-y-0.5 sm:!text-base lg:min-h-[84px] lg:!py-3"
          >
            <AppIcon name="dice" size={22} />
            <span className="whitespace-nowrap">Mini Game</span>
          </button>
        </div>
      </div>

      {/* Right Desktop Column: Daily Goal Ring + Next Badge */}
      <div className="contents lg:order-2 lg:col-span-5 lg:flex lg:flex-col lg:gap-4">
        {/* Daily Goal Ring + 7-Day Week Row */}
        <section data-tour="dash-goal" className="ac-card order-2 lg:order-none">
          <div className="flex items-center gap-3.5">
            <svg viewBox="0 0 80 80" className="h-[88px] w-[88px] shrink-0 -rotate-90" aria-hidden="true">
              <circle cx="40" cy="40" r={ringRadius} fill="none" stroke="var(--soft)" strokeWidth="9" />
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="var(--g)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={ringCirc.toFixed(1)}
                strokeDashoffset={(ringCirc * (1 - progressRatio)).toFixed(1)}
                className="transition-all duration-700"
              />
            </svg>
            <div className="min-w-0 flex-1">
              <span
                className={`mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  todayWords >= DAILY_WORD_GOAL
                    ? 'bg-[#dcfce7] text-[#15803d] dark:bg-[#14532d]/60 dark:text-[#86efac]'
                    : 'bg-[#fff0b3] text-[#9a3412] dark:bg-[#5c3d0a] dark:text-[#fde68a]'
                }`}
              >
                <AppIcon name={todayWords >= DAILY_WORD_GOAL ? 'check' : 'sprout'} size={13} />
                <span>{todayWords >= DAILY_WORD_GOAL ? 'Hebat! Target tercapai!' : 'Ayo semangat!'}</span>
              </span>
              <b className="block text-[30px] leading-none font-extrabold tabular-nums">
                {Math.min(todayWords, DAILY_WORD_GOAL)} / {DAILY_WORD_GOAL}
              </b>
              <small className="text-sm font-bold opacity-80">kata disusun hari ini</small>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {weekDays.map((d) => (
              <div
                key={d.key}
                className={`grid justify-items-center rounded-[14px] py-1.5 ${
                  d.active
                    ? 'bg-[#ffe6b8] text-[#7a4a00] dark:bg-[#5c3d0a] dark:text-[#fde68a]'
                    : 'bg-[var(--soft)] text-[var(--ink)]'
                }`}
              >
                <span className="flex h-[26px] items-center justify-center">
                  {d.active ? <AppIcon name="fire" size={20} /> : '·'}
                </span>
                <small className="text-xs font-extrabold">{d.label}</small>
              </div>
            ))}
          </div>
        </section>

        {/* Next Badge Card */}
        {nextBadge && (
          <section className="ac-card order-6 flex items-center gap-3 lg:order-none">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--soft)]">
              <AppIcon name={nextBadge.icon} size={34} />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm font-extrabold">Lencana berikutnya: {nextBadge.name}</b>
              <small className="block font-bold opacity-80">{nextBadge.desc}</small>
              <div className="ac-bar mt-1.5">
                <i
                  style={{
                    width: `${Math.min((nextBadge.current(player) / nextBadge.target) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>
          </section>
        )}
      </div>

      {/* 4 Pastel Stats Cards (2x2 on mobile, 4-column strip on desktop) */}
      <div className="order-5 grid grid-cols-2 gap-2.5 lg:order-3 lg:col-span-12 lg:grid-cols-4 lg:gap-3">
        <div className="ac-card grid justify-items-center gap-0.5 !border-[#fed7aa] !p-3 dark:!border-white/15">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#ffe3c2] dark:bg-[#5c3d0a]/60">
            <AppIcon name="fire" size={28} />
          </span>
          <b className="text-2xl font-extrabold tabular-nums">{streak} hari</b>
          <small className="font-bold opacity-80">Berturut-turut</small>
        </div>

        <div className="ac-card grid justify-items-center gap-0.5 !border-[#fde68a] !p-3 dark:!border-white/15">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#fff0b3] dark:bg-[#574914]/60">
            <AppIcon name="star" size={28} />
          </span>
          <b className="text-2xl font-extrabold tabular-nums">{formatIdNumber(player.stars)}</b>
          <small className="font-bold opacity-80">Total bintang</small>
        </div>

        <div className="ac-card grid justify-items-center gap-0.5 !border-[#bae6fd] !p-3 dark:!border-white/15">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#d6ecff] dark:bg-[#1e3a5f]/60">
            <AppIcon name="pad" size={28} />
          </span>
          <b className="text-2xl font-extrabold tabular-nums">
            {player.pd}/{index.allIds.length}
          </b>
          <small className="font-bold opacity-80">Level dimainkan</small>
        </div>

        <div className="ac-card grid justify-items-center gap-0.5 !border-[#bbf7d0] !p-3 dark:!border-white/15">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#d9f5d0] dark:bg-[#1d4428]/60">
            <AppIcon name="check" size={28} />
          </span>
          <b className="text-2xl font-extrabold tabular-nums">
            {player.hd}/{index.allIds.length}
          </b>
          <small className="font-bold opacity-80">Level hafal</small>
        </div>
      </div>
    </div>
  );
}
