import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { HelpCircle, Swords } from 'lucide-react';
import { getAyahAudioUrl, playBeep, playSuccessFanfare } from '../lib/audio';
import type { PublicProfile } from '../lib/friends';
import { SURAHS, type MushafIndex } from '../lib/mushaf';
import { BOT_COLORS, formatIdNumber } from '../lib/progress';
import {
  GAME_CATALOG,
  buildAyahPool,
  generateQuizQuestionsFromPool,
  type MiniGameId,
  type QuizQuestion,
} from '../lib/quiz';
import type { PlayerState } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';
import { DuelView } from './DuelView';

export type { MiniGameId };
export type MiniGameScreen = MiniGameId | 'duel';

interface MiniGameViewProps {
  index: MushafIndex;
  player: PlayerState;
  avatarUid?: string | null;
  authUser: User | null;
  activeGame: MiniGameScreen | null;
  onSelectGame: (game: MiniGameScreen | null) => void;
  duelRoomCode?: string | null;
  duelTargetFriend?: PublicProfile | null;
  onClearDuelLaunch?: () => void;
  onGoToProfile?: () => void;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onOpenGuide?: () => void;
}

const TOTAL_ROUNDS = 10;
const MAX_HEARTS = 5;

export function MiniGameView({
  index,
  player,
  avatarUid,
  authUser,
  activeGame,
  onSelectGame,
  duelRoomCode,
  duelTargetFriend,
  onClearDuelLaunch,
  onGoToProfile,
  onUpdateProgress,
  onOpenGuide,
}: MiniGameViewProps) {
  const [scope, setScope] = useState<'juz30' | 'juz1_5' | 'all' | string>('juz30');
  const [roundIdx, setRoundIdx] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [pickedOptIdx, setPickedOptIdx] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [resultModal, setResultModal] = useState<'none' | 'win' | 'lose'>('none');
  const [earnedCoins, setEarnedCoins] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const ayahPool = useMemo(() => buildAyahPool(index, scope), [index, scope]);

  const stopAudioAndTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlayingAudio(false);
  }, []);

  const startGame = useCallback(
    (gameId: MiniGameId) => {
      stopAudioAndTimers();
      const generated = generateQuizQuestionsFromPool(ayahPool, gameId, TOTAL_ROUNDS);
      setQuestions(generated);
      setRoundIdx(0);
      setHearts(MAX_HEARTS);
      setScore(0);
      setCombo(0);
      setBestCombo(0);
      setCorrectCount(0);
      setPickedOptIdx(null);
      setShowHint(false);
      setResultModal('none');
      setEarnedCoins(0);
      onSelectGame(gameId);
    },
    [ayahPool, onSelectGame, stopAudioAndTimers],
  );

  useEffect(() => {
    return () => stopAudioAndTimers();
  }, [stopAudioAndTimers]);

  // --- REAL-TIME DUEL QUR'AN MODE ---
  if (activeGame === 'duel') {
    return (
      <DuelView
        index={index}
        player={player}
        authUser={authUser}
        initialRoomCode={duelRoomCode}
        initialTargetFriend={duelTargetFriend}
        onClearInitialTarget={onClearDuelLaunch}
        onExit={() => {
          onClearDuelLaunch?.();
          onSelectGame(null);
        }}
        onUpdateProgress={onUpdateProgress}
        onGoToProfile={onGoToProfile}
      />
    );
  }

  // --- ACTIVE SOLO QUIZ ARENA ---
  if (activeGame) {
    const gameMeta = GAME_CATALOG.find((g) => g.id === activeGame) ?? GAME_CATALOG[0];
    const currentQ = questions[roundIdx];

    const finishRound = (
      status: 'win' | 'lose',
      finalScore: number,
      finalCorrect: number,
      maxCombo: number,
    ) => {
      stopAudioAndTimers();
      const coinsGain =
        status === 'win' ? Math.max(5, finalCorrect * 2) : Math.max(1, finalCorrect);
      if (status === 'win') {
        playSuccessFanfare(Boolean(player.snd));
      } else {
        playBeep(Boolean(player.snd), 160, 0.4, 'sawtooth');
      }
      setEarnedCoins(coinsGain);
      setResultModal(status);

      onUpdateProgress((prev) => {
        const prevMg = prev.mg ?? {};
        const prevBest = prevMg[activeGame] ?? 0;
        return {
          ...prev,
          coins: prev.coins + coinsGain,
          stars: prev.stars + finalScore,
          bc: Math.max(prev.bc, maxCombo),
          mg: {
            ...prevMg,
            [activeGame]: Math.max(prevBest, finalScore),
          },
        };
      });
    };

    const handlePickOption = (optIdx: number) => {
      if (!currentQ || pickedOptIdx !== null || resultModal !== 'none') return;
      const opt = currentQ.options[optIdx];
      setPickedOptIdx(optIdx);
      stopAudioAndTimers();

      if (opt.isCorrect) {
        const nextCombo = combo + 1;
        const nextBestCombo = Math.max(bestCombo, nextCombo);
        const gain = 20 + Math.min(nextCombo, 5) * 5;
        const nextScore = score + gain;
        const nextCorrect = correctCount + 1;

        playBeep(Boolean(player.snd), 660 + nextCombo * 25, 0.14, 'sine');
        setCombo(nextCombo);
        setBestCombo(nextBestCombo);
        setScore(nextScore);
        setCorrectCount(nextCorrect);

        onUpdateProgress((prev) => ({ ...prev, ok: prev.ok + 1 }));

        advanceTimerRef.current = window.setTimeout(() => {
          if (roundIdx + 1 >= questions.length) {
            finishRound('win', nextScore, nextCorrect, nextBestCombo);
          } else {
            setRoundIdx((r) => r + 1);
            setPickedOptIdx(null);
            setShowHint(false);
          }
        }, 1050);
      } else {
        const nextHearts = hearts - 1;
        playBeep(Boolean(player.snd), 180, 0.25, 'square');
        setHearts(nextHearts);
        setCombo(0);
        onUpdateProgress((prev) => ({ ...prev, bad: prev.bad + 1 }));

        advanceTimerRef.current = window.setTimeout(() => {
          if (nextHearts <= 0) {
            finishRound('lose', score, correctCount, bestCombo);
          } else if (roundIdx + 1 >= questions.length) {
            finishRound('win', score, correctCount, bestCombo);
          } else {
            setRoundIdx((r) => r + 1);
            setPickedOptIdx(null);
            setShowHint(false);
          }
        }, 1700);
      }
    };

    const handleToggleQuestionAudio = () => {
      if (!currentQ || !audioRef.current) return;
      const audio = audioRef.current;
      if (isPlayingAudio) {
        audio.pause();
        setIsPlayingAudio(false);
        return;
      }
      audio.src = getAyahAudioUrl(currentQ.surah, currentQ.ayah, player.qari);
      setIsPlayingAudio(true);
      audio.play().catch(() => setIsPlayingAudio(false));
    };

    const starsEarned =
      correctCount >= questions.length * 0.9 ? 3 : correctCount >= questions.length * 0.6 ? 2 : 1;

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        <audio
          ref={audioRef}
          preload="none"
          onEnded={() => setIsPlayingAudio(false)}
          onError={() => setIsPlayingAudio(false)}
        />

        {/* Top Bar */}
        <div className="flex flex-none items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-tour="game-play-exit"
            onClick={() => {
              stopAudioAndTimers();
              onSelectGame(null);
            }}
            aria-label="Keluar Mini Game"
            className="ac-sq !h-10 !w-10 !text-base"
          >
            ✕
          </button>
          <div className="min-w-0 flex-1 text-center leading-tight">
            <b className="block truncate text-base font-extrabold sm:text-lg">{gameMeta.title}</b>
            <small className="block truncate text-[13px] font-extrabold opacity-85 tabular-nums sm:text-sm">
              Soal {Math.min(roundIdx + 1, questions.length)}/{questions.length} ·{' '}
              {scope === 'juz30'
                ? 'Juz 30'
                : scope === 'juz1_5'
                  ? 'Juz 1–5'
                  : scope === 'all'
                    ? 'Semua Juz'
                    : `Juz ${scope.slice(4)}`}
            </small>
          </div>
          <button
            type="button"
            onClick={() => onUpdateProgress((p) => ({ ...p, snd: p.snd ? 0 : 1 }))}
            aria-label="Suara"
            className="ac-sq !h-10 !w-10"
          >
            <AppIcon name={player.snd ? 'spk' : 'mute'} size={20} />
          </button>
          {onOpenGuide && (
            <button
              type="button"
              data-tour="gameplay-help"
              onClick={onOpenGuide}
              aria-label="Petunjuk penggunaan"
              className="ac-sq !h-10 !w-10"
            >
              <HelpCircle size={20} />
            </button>
          )}
        </div>

        {/* HUD Bar */}
        <div className="flex flex-none items-center gap-2 px-1 font-extrabold">
          <span className="inline-flex items-center gap-0.5" aria-label={`Nyawa: ${hearts}`}>
            {Array.from({ length: MAX_HEARTS }, (_, i) => (
              <AppIcon key={i} name={i < hearts ? 'heart' : 'heart0'} size={17} />
            ))}
          </span>
          <div className="ac-bar h-[13px] flex-1 border-2 border-white/80">
            <i style={{ width: `${((roundIdx + 1) / Math.max(1, questions.length)) * 100}%` }} />
          </div>
          {combo >= 2 && (
            <span className="ac-pill !bg-[#fff0b3] !px-2.5 !py-0.5 !text-xs !text-[#9a3412] tabular-nums">
              <AppIcon name="fire" size={14} /> x{combo}
            </span>
          )}
          <span className="ac-pill !px-3 !py-0.5 !text-sm tabular-nums">
            <AppIcon name="star" size={16} /> {formatIdNumber(score)}
          </span>
        </div>

        {/* Scrollable Question + Choices */}
        {currentQ ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-0.5 pb-2 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4 lg:space-y-0">
            <section className="ac-page space-y-2.5 !p-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--gd)] dark:text-[#9ee067] sm:text-sm">
                  {currentQ.promptLabel}
                </span>

                <div className="flex items-center gap-1.5">
                  {(() => {
                    const audioLocked = Boolean(
                      currentQ.revealAudioOnlyAfterPick && pickedOptIdx === null,
                    );
                    return (
                      <button
                        type="button"
                        data-tour="game-play-audio"
                        disabled={audioLocked}
                        title={
                          audioLocked
                            ? 'Audio tersedia setelah menjawab agar tidak membocorkan jawaban'
                            : 'Dengarkan bacaan ayat'
                        }
                        onClick={handleToggleQuestionAudio}
                        className={`ac-pill !px-2.5 !py-0.5 !text-xs ${
                          audioLocked
                            ? 'cursor-not-allowed opacity-50'
                            : isPlayingAudio
                              ? 'cursor-pointer !bg-[#4a9be0] !text-white'
                              : 'cursor-pointer'
                        }`}
                      >
                        <AppIcon name={isPlayingAudio ? 'pause' : 'spk'} size={14} />
                        <span>
                          {audioLocked ? 'Setelah Jawab' : isPlayingAudio ? 'Jeda' : 'Dengar'}
                        </span>
                      </button>
                    );
                  })()}
                  {currentQ.hintTranslation && (
                    <button
                      type="button"
                      data-tour="game-play-hint"
                      onClick={() => setShowHint((v) => !v)}
                      className="ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs"
                    >
                      <AppIcon name="bulb" size={14} />
                      <span>{showHint ? 'Tutup' : 'Bantu'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                dir="rtl"
                style={{ wordSpacing: '0.24em' }}
                className="font-uth rounded-2xl bg-[var(--soft)]/70 px-3 py-3 text-center text-[24px] leading-[2] sm:text-[26px]"
              >
                {currentQ.arabicPrompt && <span>{currentQ.arabicPrompt}</span>}
                {(currentQ.blankLabel || currentQ.maskedTail) && (
                  <span className="mx-1.5 inline-block rounded-xl border-2 border-dashed border-[#9bc86a] bg-[#7cb518]/15 px-3 py-0.5 font-display text-sm font-extrabold text-[var(--gd)] align-middle dark:text-[#9ee067]">
                    {currentQ.blankLabel ?? '… ujung ayat …'}
                  </span>
                )}
                {currentQ.arabicAfter && <span>{currentQ.arabicAfter}</span>}
              </div>

              {showHint && currentQ.hintTranslation && (
                <p className="font-body rounded-xl bg-[var(--soft)] px-3 py-2 text-xs leading-relaxed sm:text-sm">
                  <b>Arti ayat:</b> {currentQ.hintTranslation}
                </p>
              )}

              {pickedOptIdx !== null && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-bold sm:text-sm ${
                    currentQ.options[pickedOptIdx]?.isCorrect
                      ? 'bg-[#dcfce7] text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]'
                      : 'bg-[#fee2e2] text-[#991b1b] dark:bg-[#7f1d1d]/50 dark:text-[#fecaca]'
                  }`}
                >
                  {currentQ.options[pickedOptIdx]?.isCorrect ? 'Benar! ' : 'Kurang tepat. '}
                  {currentQ.answerInfo}
                </div>
              )}
            </section>

            <div
              data-tour="game-play-options"
              className={`grid gap-2.5 lg:col-span-6 ${
                currentQ.compactGridOptions ? 'grid-cols-2' : ''
              }`}
            >
              {currentQ.options.map((opt, idx) => {
                const isPicked = pickedOptIdx === idx;
                const revealed = pickedOptIdx !== null;
                let borderStyle = 'border-white/80 dark:border-white/15';
                let bgStyle = 'bg-[var(--card)]';

                if (revealed) {
                  if (opt.isCorrect) {
                    borderStyle = 'border-[#43c463]';
                    bgStyle = 'bg-[#dcfce7] dark:bg-[#14532d]/60';
                  } else if (isPicked && !opt.isCorrect) {
                    borderStyle = 'border-[#e5484d]';
                    bgStyle = 'bg-[#fee2e2] dark:bg-[#7f1d1d]/55 animate-shake';
                  }
                }

                return (
                  <button
                    key={`${roundIdx}-${opt.id}-${idx}`}
                    type="button"
                    disabled={revealed}
                    onClick={() => handlePickOption(idx)}
                    dir={opt.isRtl ? 'rtl' : 'ltr'}
                    style={opt.isRtl ? { wordSpacing: '0.24em' } : undefined}
                    className={`w-full cursor-pointer rounded-[22px] border-2 px-4 py-3 shadow-[0_4px_0_rgba(0,0,0,0.08)] transition active:translate-y-0.5 disabled:cursor-default ${borderStyle} ${bgStyle} ${
                      opt.isRtl
                        ? currentQ.compactGridOptions
                          ? 'font-uth text-center text-[24px] leading-[1.85] sm:text-[26px]'
                          : 'font-uth text-right text-[24px] leading-[1.85] sm:text-[26px]'
                        : 'text-left text-[15px] font-bold leading-snug sm:text-base'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="block">{opt.label}</span>
                        {opt.subLabel && (
                          <small className="font-uth mt-0.5 block text-[20px] leading-[1.65] opacity-80 sm:text-[22px]">
                            {opt.subLabel}
                          </small>
                        )}
                      </div>
                      {revealed && opt.isCorrect && (
                        <AppIcon name="check" size={22} className="shrink-0" />
                      )}
                      {revealed && isPicked && !opt.isCorrect && (
                        <AppIcon name="cross" size={22} className="shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="ac-card p-6 text-center">
            <p className="font-bold">
              Belum cukup ayat pada Juz ini untuk mode ini. Coba pilih Juz 30 atau Semua Juz.
            </p>
            <button
              type="button"
              onClick={() => onSelectGame(null)}
              className="ac-btn ac-btn--blue mt-3 w-full"
            >
              Kembali
            </button>
          </div>
        )}

        {/* Result Modal */}
        {resultModal !== 'none' && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
            {resultModal === 'win' &&
              Array.from({ length: 28 }, (_, i) => (
                <i
                  key={i}
                  className="confetti-piece"
                  style={{
                    left: `${(i * 3.5) % 100}%`,
                    background: BOT_COLORS[i % BOT_COLORS.length],
                    animationDelay: `${(i % 7) * 0.1}s`,
                  }}
                />
              ))}
            <div className="ac-card w-[min(360px,100%)] !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
              <div className="flex justify-center">
                <BotAvatar
                  charIndex={player.char}
                  colorIndex={player.bot}
                  hatIndex={player.hat}
                  uid={avatarUid}
                  size={86}
                />
              </div>
              <h2 className="mt-1 text-[28px] font-extrabold">
                {resultModal === 'win' ? 'Hebat!' : 'Nyawa Habis!'}
              </h2>
              {resultModal === 'win' && (
                <div className="mt-1 flex justify-center gap-1">
                  {Array.from({ length: 3 }, (_, i) => (
                    <AppIcon key={i} name={i < starsEarned ? 'star' : 'star0'} size={36} />
                  ))}
                </div>
              )}
              <p className="mt-1 text-sm font-bold opacity-85">
                {gameMeta.title} · Benar {correctCount}/{questions.length}
              </p>
              <p className="mt-2 flex items-center justify-center gap-3 font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="star" size={18} /> {formatIdNumber(score)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="coin" size={18} /> +{earnedCoins}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="fire" size={18} /> x{bestCombo}
                </span>
              </p>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => startGame(activeGame)}
                  className="ac-btn w-full"
                >
                  Main Lagi
                </button>
                <button
                  type="button"
                  onClick={() => onSelectGame(null)}
                  className="ac-btn ac-btn--blue w-full"
                >
                  Pilih Mini Game Lain
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- MINI GAME HUB ---
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-4">
        <section className="flex items-center gap-3 rounded-[28px] border-2 border-white/40 bg-gradient-to-br from-[#ffb840] to-[#f59e0b] p-4 text-white shadow-[0_8px_0_#c27a06,var(--sh)] lg:col-span-6">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/20">
            <AppIcon name="dice" size={38} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight font-extrabold text-white">Mini Game Qur’an</h2>
            <p className="text-xs font-bold opacity-95 sm:text-sm">
              Uji hafalan &amp; pemahaman lewat kuis seru atau duel bareng teman!
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="fire" size={12} /> Combo Terbaik x{player.bc}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5">
                <AppIcon name="trophy" size={12} /> Solo &amp; Duel 1v1
              </span>
            </div>
          </div>
        </section>

        {/* Scope / Juz Filter */}
        <section
          data-tour="game-scope"
          className="ac-card space-y-2.5 !p-3.5 lg:col-span-6 lg:flex lg:flex-col lg:justify-center"
        >
          <span className="block text-xs font-extrabold opacity-80 sm:text-sm">
            1. Pilih Cakupan Ayat
          </span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'juz30', label: "Juz 30 ('Amma)" },
              { id: 'juz1_5', label: 'Juz 1 – 5' },
              { id: 'all', label: 'Semua 30 Juz' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`cursor-pointer rounded-xl border-2 px-2 py-2 text-center text-xs leading-tight font-extrabold transition active:translate-y-0.5 sm:text-sm ${
                  scope === opt.id
                    ? 'border-white/50 bg-gradient-to-b from-[#92d034] to-[#7cb518] text-white shadow-[0_3px_0_#5b8f0c]'
                    : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 pt-0.5 text-xs font-extrabold sm:text-sm">
            <span className="shrink-0 opacity-80">Atau Juz tertentu:</span>
            <select
              value={scope.startsWith('juz:') ? scope : ''}
              onChange={(e) => setScope(e.target.value || 'juz30')}
              className="h-9 flex-1 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2.5 text-xs font-extrabold text-[var(--ink)] sm:text-sm"
            >
              <option value="">-- Pilih Juz (1–30) --</option>
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i + 1} value={`juz:${i + 1}`}>
                  Juz {i + 1} ({SURAHS[index.juzStarts[i][0] - 1]?.id ?? ''})
                </option>
              ))}
            </select>
          </label>
        </section>
      </div>

      {/* Featured Multiplayer Mode: Duel Qur'an — Main Bareng */}
      <button
        type="button"
        onClick={() => onSelectGame('duel')}
        className="flex w-full cursor-pointer items-center gap-3 rounded-[26px] border-2 border-white/45 bg-gradient-to-r from-[#63b2f2] via-[#4a9be0] to-[#3b82f6] p-4 text-left text-white shadow-[0_6px_0_#2563eb,var(--sh)] transition hover:-translate-y-0.5 active:translate-y-0.5"
      >
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20">
          <Swords size={30} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="text-lg leading-tight font-extrabold sm:text-xl">
              Duel Qur’an — Main Bareng
            </b>
            <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-extrabold">
              1v1 Real-Time
            </span>
          </div>
          <p className="mt-0.5 text-xs font-bold opacity-95 sm:text-sm">
            Adu cepat &amp; tepat dengan teman lewat kode ruang atau tantangan langsung!
          </p>
        </div>
      </button>

      {/* Solo Game Cards */}
      <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3.5">
        {GAME_CATALOG.map((g, gIdx) => {
          const highScore = player.mg?.[g.id] ?? 0;
          return (
            <button
              key={g.id}
              type="button"
              data-tour={gIdx === 0 ? 'game-first-card' : undefined}
              onClick={() => startGame(g.id)}
              className="ac-card flex h-full w-full cursor-pointer items-center gap-3 !rounded-[24px] !p-4 text-left transition hover:-translate-y-0.5 hover:brightness-[1.02] active:translate-y-0.5"
            >
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl dark:bg-white/10 ${g.accentBg}`}
              >
                <AppIcon name={g.icon} size={32} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <b className="truncate text-[17px] leading-tight font-extrabold sm:text-lg">
                    {g.title}
                  </b>
                  <span className="ac-pill shrink-0 !px-2.5 !py-0.5 !text-xs">{g.badgeText}</span>
                </div>
                <p className="mt-0.5 text-xs font-bold opacity-80 sm:text-sm">{g.subtitle}</p>
                {highScore > 0 && (
                  <small className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold text-[var(--gd)] dark:text-[#9ee067]">
                    <AppIcon name="trophy" size={13} /> Skor terbaik: {formatIdNumber(highScore)}
                  </small>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
