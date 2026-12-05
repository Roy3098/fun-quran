import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { HelpCircle, Swords } from 'lucide-react';
import { getAyahAudioUrl, playBeep, playSuccessFanfare } from '../lib/audio';
import type { DuelRoom } from '../lib/duels';
import type { PublicProfile } from '../lib/friends';
import { SURAHS, type MushafIndex } from '../lib/mushaf';
import { BOT_COLORS, formatIdNumber } from '../lib/progress';
import {
  GAME_CATALOG,
  MINI_GAME_LEVELS,
  buildAyahPool,
  computeQuestionDurationSeconds,
  generateMixedQuizQuestions,
  generateQuizQuestionsFromPool,
  type MiniGameId,
  type QuizQuestion,
} from '../lib/quiz';
import type { MiniGameLevel, PlayerState } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';
import { DuelView } from './DuelView';

export type { MiniGameId };
export type MiniGameScreen = MiniGameId | 'acak' | 'duel';

interface MiniGameViewProps {
  index: MushafIndex;
  player: PlayerState;
  avatarUid?: string | null;
  authUser: User | null;
  sharedMyDuels?: DuelRoom[];
  activeGame: MiniGameScreen | null;
  onSelectGame: (game: MiniGameScreen | null) => void;
  duelRoomCode?: string | null;
  controlledDuelRoomCode?: string | null;
  onControlledDuelRoomCodeChange?: (roomCode: string | null) => void;
  duelTargetFriend?: PublicProfile | null;
  onClearDuelLaunch?: () => void;
  onGoToProfile?: () => void;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onOpenGuide?: () => void;
}

const MG_LEVEL_STORAGE_KEY = 'funquran_mg_level';

function getInitialMiniGameLevel(): MiniGameLevel {
  try {
    const raw = Number(localStorage.getItem(MG_LEVEL_STORAGE_KEY));
    if (raw === 1 || raw === 2 || raw === 3) return raw;
  } catch {
    // Ignore storage error
  }
  return 2;
}

export function MiniGameView({
  index,
  player,
  avatarUid,
  authUser,
  sharedMyDuels,
  activeGame,
  onSelectGame,
  duelRoomCode,
  controlledDuelRoomCode,
  onControlledDuelRoomCodeChange,
  duelTargetFriend,
  onClearDuelLaunch,
  onGoToProfile,
  onUpdateProgress,
  onOpenGuide,
}: MiniGameViewProps) {
  const [scope, setScope] = useState<'juz30' | 'juz1_5' | 'all' | string>('juz30');
  const [selectedLevel, setSelectedLevel] = useState<MiniGameLevel>(getInitialMiniGameLevel);
  const [activeGameLevel, setActiveGameLevel] = useState<MiniGameLevel>(getInitialMiniGameLevel);

  const [roundIdx, setRoundIdx] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [score, setScore] = useState(0);
  const [speedBonusTotal, setSpeedBonusTotal] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [pickedOptIdx, setPickedOptIdx] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [resultModal, setResultModal] = useState<'none' | 'win' | 'lose'>('none');
  const [earnedCoins, setEarnedCoins] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [lastGainBadge, setLastGainBadge] = useState<string | null>(null);

  // Per-question timer
  const [qTimeTotal, setQTimeTotal] = useState<number | null>(null);
  const [qTimeLeft, setQTimeLeft] = useState(0);
  const [qTimerArmed, setQTimerArmed] = useState(false);
  const [questionTimeDelta, setQuestionTimeDelta] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const ayahPool = useMemo(() => buildAyahPool(index, scope), [index, scope]);

  const handleSelectLevel = (lvl: MiniGameLevel) => {
    setSelectedLevel(lvl);
    try {
      localStorage.setItem(MG_LEVEL_STORAGE_KEY, String(lvl));
    } catch {
      // Ignore storage error
    }
  };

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

  const setupQuestionTimer = useCallback(
    (q: QuizQuestion | undefined, lvl: MiniGameLevel, timeDeltaSec = 0) => {
      if (!q) {
        setQTimeTotal(null);
        setQTimeLeft(0);
        setQTimerArmed(false);
        setQuestionTimeDelta(0);
        return;
      }
      const baseDur = computeQuestionDurationSeconds(q, lvl);
      if (baseDur === null) {
        setQTimeTotal(null);
        setQTimeLeft(0);
        setQTimerArmed(false);
        setQuestionTimeDelta(0);
        return;
      }
      const dur = Math.max(5, baseDur + timeDeltaSec);
      const actualDelta = dur - baseDur;
      setQTimeTotal(dur);
      setQTimeLeft(dur);
      setQTimerArmed(true);
      setQuestionTimeDelta(actualDelta);
      setTimedOut(false);
      setLastGainBadge(null);
    },
    [],
  );

  const startGame = useCallback(
    (gameId: MiniGameId | 'acak', overrideLevel?: MiniGameLevel) => {
      stopAudioAndTimers();
      const lvl = overrideLevel ?? selectedLevel;
      const lvlCfg = MINI_GAME_LEVELS.find((l) => l.level === lvl) ?? MINI_GAME_LEVELS[1];
      const generated =
        gameId === 'acak'
          ? generateMixedQuizQuestions(ayahPool, lvlCfg.rounds)
          : generateQuizQuestionsFromPool(ayahPool, gameId, lvlCfg.rounds);

      setActiveGameLevel(lvl);
      setQuestions(generated);
      setRoundIdx(0);
      setHearts(lvlCfg.hearts);
      setScore(0);
      setSpeedBonusTotal(0);
      setCombo(0);
      setBestCombo(0);
      setCorrectCount(0);
      setPickedOptIdx(null);
      setShowHint(false);
      setResultModal('none');
      setEarnedCoins(0);
      setupQuestionTimer(generated[0], lvl);
      onSelectGame(gameId);
    },
    [ayahPool, onSelectGame, selectedLevel, setupQuestionTimer, stopAudioAndTimers],
  );

  useEffect(() => {
    return () => stopAudioAndTimers();
  }, [stopAudioAndTimers]);

  const levelCfg = MINI_GAME_LEVELS.find((l) => l.level === activeGameLevel) ?? MINI_GAME_LEVELS[1];
  const activeSoloGame = activeGame && activeGame !== 'duel' ? activeGame : null;
  const currentQ = activeSoloGame ? questions[roundIdx] : undefined;

  const finishRound = useCallback(
    (
      status: 'win' | 'lose',
      finalScore: number,
      finalCorrect: number,
      maxCombo: number,
      gameKey: MiniGameId | 'acak',
    ) => {
      stopAudioAndTimers();
      setQTimerArmed(false);
      const coinsGain =
        status === 'win'
          ? Math.max(5, finalCorrect * 2) + levelCfg.bonusCoins
          : Math.max(1, finalCorrect);
      if (status === 'win') {
        playSuccessFanfare(Boolean(player.snd));
      } else {
        playBeep(Boolean(player.snd), 160, 0.4, 'sawtooth');
      }
      setEarnedCoins(coinsGain);
      setResultModal(status);

      onUpdateProgress((prev) => {
        const prevMg = prev.mg ?? {};
        const prevBest = prevMg[gameKey] ?? 0;
        const levelKey = `${gameKey}_l${activeGameLevel}`;
        const prevLevelBest = prevMg[levelKey] ?? 0;
        return {
          ...prev,
          coins: prev.coins + coinsGain,
          stars: prev.stars + finalScore,
          bc: Math.max(prev.bc, maxCombo),
          mg: {
            ...prevMg,
            [gameKey]: Math.max(prevBest, finalScore),
            [levelKey]: Math.max(prevLevelBest, finalScore),
          },
        };
      });
    },
    [activeGameLevel, levelCfg.bonusCoins, onUpdateProgress, player.snd, stopAudioAndTimers],
  );

  // Per-question countdown interval for Level 2 & Level 3
  useEffect(() => {
    if (
      !activeSoloGame ||
      !currentQ ||
      !qTimerArmed ||
      qTimeTotal === null ||
      pickedOptIdx !== null ||
      resultModal !== 'none'
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setQTimeLeft((prev) => {
        if (prev <= 0) return 0;
        const next = prev - 1;
        if (next > 0 && next <= 5) {
          playBeep(Boolean(player.snd), next <= 2 ? 980 : 780, 0.05, 'sine');
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    activeSoloGame,
    currentQ,
    qTimerArmed,
    qTimeTotal,
    pickedOptIdx,
    resultModal,
    player.snd,
  ]);

  // Handle per-question timeout
  useEffect(() => {
    if (
      !activeSoloGame ||
      !currentQ ||
      !qTimerArmed ||
      qTimeTotal === null ||
      qTimeTotal <= 0 ||
      qTimeLeft > 0 ||
      pickedOptIdx !== null ||
      resultModal !== 'none'
    ) {
      return;
    }

    setQTimerArmed(false);
    setTimedOut(true);
    setPickedOptIdx(-1);
    stopAudioAndTimers();

    const nextHearts = hearts - 1;
    playBeep(Boolean(player.snd), 180, 0.25, 'square');
    setHearts(nextHearts);
    setCombo(0);
    onUpdateProgress((prev) => ({ ...prev, bad: prev.bad + 1 }));

    advanceTimerRef.current = window.setTimeout(() => {
      if (nextHearts <= 0) {
        finishRound('lose', score, correctCount, bestCombo, activeSoloGame);
      } else if (roundIdx + 1 >= questions.length) {
        finishRound('win', score, correctCount, bestCombo, activeSoloGame);
      } else {
        const nextIdx = roundIdx + 1;
        setRoundIdx(nextIdx);
        setPickedOptIdx(null);
        setShowHint(false);
        setupQuestionTimer(questions[nextIdx], activeGameLevel);
      }
    }, 1600);
  }, [
    activeSoloGame,
    activeGameLevel,
    bestCombo,
    correctCount,
    currentQ,
    finishRound,
    hearts,
    onUpdateProgress,
    pickedOptIdx,
    player.snd,
    qTimeLeft,
    qTimeTotal,
    qTimerArmed,
    questions,
    resultModal,
    roundIdx,
    score,
    setupQuestionTimer,
    stopAudioAndTimers,
  ]);

  const handlePickOption = useCallback(
    (optIdx: number) => {
      if (!activeSoloGame || !currentQ || pickedOptIdx !== null || resultModal !== 'none') {
        return;
      }
      const opt = currentQ.options[optIdx];
      if (!opt) return;

      setPickedOptIdx(optIdx);
      setQTimerArmed(false);
      stopAudioAndTimers();

      if (opt.isCorrect) {
        const nextCombo = combo + 1;
        const nextBestCombo = Math.max(bestCombo, nextCombo);
        const baseGain = 20 + Math.min(nextCombo, 5) * 5;
        const feverMult = nextCombo >= 6 ? 1.5 : nextCombo >= 3 ? 1.25 : 1;
        const speedPts =
          qTimeTotal && qTimeLeft > 0
            ? qTimeLeft >= qTimeTotal * 0.55
              ? 15
              : Math.max(3, Math.round((qTimeLeft / qTimeTotal) * 12))
            : 0;
        const gain = Math.round((baseGain + speedPts) * feverMult * levelCfg.scoreMult);
        const nextScore = score + gain;
        const nextSpeedTotal = speedBonusTotal + speedPts;
        const nextCorrect = correctCount + 1;
        const hasNextRound = roundIdx + 1 < questions.length;
        const comboBonusSec =
          levelCfg.timed && hasNextRound && nextCombo % 3 === 0
            ? nextCombo % 6 === 0
              ? 5
              : 3
            : 0;

        playBeep(Boolean(player.snd), 660 + Math.min(nextCombo, 15) * 25, 0.14, 'sine');
        setCombo(nextCombo);
        setBestCombo(nextBestCombo);
        setScore(nextScore);
        setSpeedBonusTotal(nextSpeedTotal);
        setCorrectCount(nextCorrect);

        const tags: string[] = [`+${gain}`];
        if (speedPts >= 15) tags.push('Kilat!');
        if (nextCombo >= 3) tags.push(`Combo x${nextCombo}`);
        if (comboBonusSec > 0) tags.push(`+${comboBonusSec}d Soal Berikutnya`);
        setLastGainBadge(tags.join(' · '));

        onUpdateProgress((prev) => ({ ...prev, ok: prev.ok + 1 }));

        advanceTimerRef.current = window.setTimeout(() => {
          if (roundIdx + 1 >= questions.length) {
            finishRound('win', nextScore, nextCorrect, nextBestCombo, activeSoloGame);
          } else {
            const nextIdx = roundIdx + 1;
            setRoundIdx(nextIdx);
            setPickedOptIdx(null);
            setShowHint(false);
            setupQuestionTimer(questions[nextIdx], activeGameLevel, comboBonusSec);
          }
        }, 1050);
      } else {
        const nextHearts = hearts - 1;
        const hasNextRound = roundIdx + 1 < questions.length;
        const wrongPenaltySec = levelCfg.timed ? (activeGameLevel === 3 ? 4 : 3) : 0;
        const nextRoundDelta =
          nextHearts > 0 && hasNextRound && wrongPenaltySec > 0 ? -wrongPenaltySec : 0;

        playBeep(Boolean(player.snd), 180, 0.25, 'square');
        setHearts(nextHearts);
        setCombo(0);
        if (wrongPenaltySec > 0) {
          setQTimeLeft((prev) => Math.max(0, prev - wrongPenaltySec));
          setLastGainBadge(
            nextHearts > 0 && hasNextRound
              ? `-${wrongPenaltySec}d Soal Berikutnya`
              : `-${wrongPenaltySec}d Waktu`,
          );
        } else {
          setLastGainBadge(null);
        }
        onUpdateProgress((prev) => ({ ...prev, bad: prev.bad + 1 }));

        advanceTimerRef.current = window.setTimeout(() => {
          if (nextHearts <= 0) {
            finishRound('lose', score, correctCount, bestCombo, activeSoloGame);
          } else if (!hasNextRound) {
            finishRound('win', score, correctCount, bestCombo, activeSoloGame);
          } else {
            const nextIdx = roundIdx + 1;
            setRoundIdx(nextIdx);
            setPickedOptIdx(null);
            setShowHint(false);
            setupQuestionTimer(questions[nextIdx], activeGameLevel, nextRoundDelta);
          }
        }, 1650);
      }
    },
    [
      activeGameLevel,
      activeSoloGame,
      bestCombo,
      combo,
      correctCount,
      currentQ,
      finishRound,
      hearts,
      levelCfg.scoreMult,
      levelCfg.timed,
      onUpdateProgress,
      pickedOptIdx,
      player.snd,
      qTimeLeft,
      qTimeTotal,
      questions,
      resultModal,
      roundIdx,
      score,
      setupQuestionTimer,
      speedBonusTotal,
      stopAudioAndTimers,
    ],
  );

  // Desktop keyboard shortcuts (1-4 to pick option)
  const keyboardRef = useRef({
    canPick: false,
    optCount: 0,
    onPick: (_idx: number) => {},
  });
  keyboardRef.current = {
    canPick: Boolean(activeSoloGame && currentQ && pickedOptIdx === null && resultModal === 'none'),
    optCount: currentQ?.options.length ?? 0,
    onPick: handlePickOption,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (!keyboardRef.current.canPick) return;
      const num = Number(e.key);
      if (num >= 1 && num <= 4 && num <= keyboardRef.current.optCount) {
        e.preventDefault();
        keyboardRef.current.onPick(num - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // --- REAL-TIME DUEL QUR'AN MODE ---
  if (activeGame === 'duel') {
    return (
      <DuelView
        index={index}
        player={player}
        authUser={authUser}
        sharedMyDuels={sharedMyDuels}
        initialRoomCode={duelRoomCode}
        controlledRoomCode={controlledDuelRoomCode}
        onControlledRoomCodeChange={onControlledDuelRoomCodeChange}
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
  if (activeSoloGame) {
    const gameMeta =
      activeSoloGame === 'acak'
        ? {
            id: 'acak' as const,
            title: 'Kuis Acak Campuran',
            subtitle: 'Campuran semua mode tantangan Al-Qur’an.',
            icon: 'burst' as const,
            accentBg: 'bg-[#ede9fe]',
            badgeText: 'Semua Mode',
          }
        : GAME_CATALOG.find((g) => g.id === activeSoloGame) ?? GAME_CATALOG[0];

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
              setQTimerArmed(false);
              onSelectGame(null);
            }}
            aria-label="Keluar Mini Game"
            className="ac-sq !h-10 !w-10 !text-base"
          >
            ✕
          </button>
          <div className="min-w-0 flex-1 text-center leading-tight">
            <b className="block truncate text-base font-extrabold sm:text-lg">{gameMeta.title}</b>
            <small className="block truncate text-[12px] font-extrabold opacity-85 tabular-nums sm:text-sm">
              Soal {Math.min(roundIdx + 1, questions.length)}/{questions.length} · Level{' '}
              {activeGameLevel} ({levelCfg.scoreMult}x) ·{' '}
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
        <div className="flex flex-none flex-col gap-1 px-1 font-extrabold">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-0.5" aria-label={`Nyawa: ${hearts}`}>
              {Array.from({ length: levelCfg.hearts }, (_, i) => (
                <AppIcon key={i} name={i < hearts ? 'heart' : 'heart0'} size={17} />
              ))}
            </span>
            <div className="ac-bar h-[13px] flex-1 border-2 border-white/80">
              <i style={{ width: `${((roundIdx + 1) / Math.max(1, questions.length)) * 100}%` }} />
            </div>
            {combo >= 2 && (
              <span
                className={`ac-pill !px-2 !py-0.5 !text-xs tabular-nums ${
                  combo >= 3
                    ? '!bg-gradient-to-b !from-[#ffb840] !to-[#f97316] !text-white'
                    : '!bg-[#fff0b3] !text-[#9a3412]'
                }`}
              >
                <AppIcon name="fire" size={14} /> x{combo}
              </span>
            )}
            {qTimeTotal !== null && (
              <span
                className={`ac-pill !px-2.5 !py-0.5 !text-xs tabular-nums sm:!text-sm ${
                  qTimeLeft <= 5
                    ? 'animate-pulse !border-[#fca5a5] !bg-[#fee2e2] !text-[#b91c1c]'
                    : '!bg-[#ede9fe] !text-[#5b21b6] dark:!bg-[#4c1d95]/70 dark:!text-[#ede9fe]'
                }`}
                title="Sisa waktu soal ini (timer otomatis)"
              >
                <AppIcon name="timer" size={14} />
                <span>{qTimeLeft}d</span>
                {questionTimeDelta !== 0 && pickedOptIdx === null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-white ${
                      questionTimeDelta > 0 ? 'bg-[#22c55e]' : 'bg-[#ef4444]'
                    }`}
                  >
                    {questionTimeDelta > 0 ? `+${questionTimeDelta}d` : `${questionTimeDelta}d`}
                  </span>
                )}
              </span>
            )}
            <span className="ac-pill !px-2.5 !py-0.5 !text-sm tabular-nums">
              <AppIcon name="star" size={16} /> {formatIdNumber(score)}
            </span>
          </div>

          {qTimeTotal !== null && qTimeTotal > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  qTimeLeft <= 5
                    ? 'bg-[#ef4444]'
                    : qTimeLeft <= qTimeTotal * 0.45
                      ? 'bg-[#f59e0b]'
                      : 'bg-[#8b5cf6]'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, (qTimeLeft / qTimeTotal) * 100))}%`,
                }}
              />
            </div>
          )}
        </div>

        {/* Scrollable Question + Choices */}
        {currentQ ? (
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-0.5 pb-2 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4 lg:space-y-0">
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
                    pickedOptIdx >= 0 && currentQ.options[pickedOptIdx]?.isCorrect
                      ? 'bg-[#dcfce7] text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]'
                      : 'bg-[#fee2e2] text-[#991b1b] dark:bg-[#7f1d1d]/50 dark:text-[#fecaca]'
                  }`}
                >
                  {lastGainBadge ? (
                    <b
                      className={`mr-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        lastGainBadge.startsWith('-')
                          ? 'bg-[#ef4444] text-white'
                          : 'bg-white/75 text-[#92400e] dark:bg-black/25 dark:text-[#fde68a]'
                      }`}
                    >
                      {lastGainBadge}
                    </b>
                  ) : null}
                  {timedOut
                    ? 'Waktu habis! '
                    : pickedOptIdx >= 0 && currentQ.options[pickedOptIdx]?.isCorrect
                      ? 'Benar! '
                      : 'Kurang tepat. '}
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
                      <span
                        aria-hidden="true"
                        className="font-display hidden h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/8 text-xs font-extrabold opacity-65 lg:inline-flex dark:bg-white/15"
                      >
                        {idx + 1}
                      </span>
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
            <div className="ac-card w-[min(370px,100%)] !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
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
                {gameMeta.title} · Level {activeGameLevel} · Benar {correctCount}/{questions.length}
              </p>
              <p className="mt-2 flex flex-wrap items-center justify-center gap-3 font-extrabold tabular-nums">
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
              {activeGameLevel >= 2 && speedBonusTotal > 0 && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#ede9fe] px-3 py-1 text-xs font-extrabold text-[#5b21b6] tabular-nums dark:bg-[#4c1d95]/60 dark:text-[#ede9fe]">
                  <AppIcon name="timer" size={14} />
                  <span>Bonus kecepatan +{formatIdNumber(speedBonusTotal)} poin</span>
                </p>
              )}
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => startGame(activeSoloGame, activeGameLevel)}
                  className="ac-btn w-full"
                >
                  Main Lagi
                </button>
                {resultModal === 'win' && activeGameLevel < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextLvl = (activeGameLevel + 1) as MiniGameLevel;
                      handleSelectLevel(nextLvl);
                      startGame(activeSoloGame, nextLvl);
                    }}
                    className="ac-btn ac-btn--orange w-full"
                  >
                    Lanjut ke Level {activeGameLevel + 1}!
                  </button>
                )}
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
  const mixedBest = player.mg?.[`acak_l${selectedLevel}`] ?? player.mg?.acak ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-4">
        <section className="flex items-center gap-3 rounded-[28px] border-2 border-white/40 bg-gradient-to-br from-[#ffb840] to-[#f59e0b] p-4 text-white shadow-[0_8px_0_#c27a06,var(--sh)] lg:col-span-5">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/20">
            <AppIcon name="dice" size={38} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight font-extrabold text-white">Mini Game Qur’an</h2>
            <p className="text-xs font-bold opacity-95 sm:text-sm">
              Pilih level tantangan dengan timer, atau duel bareng teman!
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="fire" size={12} /> Combo Terbaik x{player.bc}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5">
                <AppIcon name="trophy" size={12} /> Solo 3 Level &amp; Duel 1v1
              </span>
            </div>
          </div>
        </section>

        {/* Scope + Level Selector */}
        <section
          data-tour="game-scope"
          className="ac-card space-y-2.5 !p-3.5 lg:col-span-7"
        >
          <div className="space-y-1.5">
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
          </div>

          <div
            data-tour="game-level"
            className="space-y-1.5 border-t border-black/8 pt-2 dark:border-white/10"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold opacity-80 sm:text-sm">
                2. Pilih Level
              </span>
              <span className="rounded-full bg-[var(--soft)] px-2 py-0.5 text-[11px] font-extrabold opacity-85">
                {selectedLevel === 1 ? 'Tanpa timer' : 'Timer otomatis'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MINI_GAME_LEVELS.map((cfg) => {
                const isSelected = selectedLevel === cfg.level;
                const activeStyle =
                  cfg.level === 1
                    ? 'border-white/55 bg-gradient-to-b from-[#4ade80] to-[#22c55e] text-white shadow-[0_2px_0_#15803d]'
                    : cfg.level === 2
                      ? 'border-white/55 bg-gradient-to-b from-[#ffb840] to-[#f59e0b] text-white shadow-[0_2px_0_#c27a06]'
                      : 'border-white/55 bg-gradient-to-b from-[#a855f7] to-[#7c3aed] text-white shadow-[0_2px_0_#5b21b6]';

                return (
                  <button
                    key={cfg.level}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectLevel(cfg.level)}
                    className={`cursor-pointer rounded-xl border-2 px-1.5 py-1.5 text-center transition duration-150 active:translate-y-0.5 ${
                      isSelected
                        ? activeStyle
                        : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
                    }`}
                  >
                    <b className="block text-xs leading-tight font-extrabold sm:text-[13px]">
                      {cfg.title}
                    </b>
                    <small className="mt-0.5 block text-[10px] leading-tight font-bold opacity-90">
                      {cfg.badge} · {cfg.scoreMult}x
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Featured Cards: Duel 1v1 + Mixed Marathon */}
      <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3.5">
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

        <button
          type="button"
          onClick={() => startGame('acak')}
          className="flex w-full cursor-pointer items-center gap-3 rounded-[26px] border-2 border-white/45 bg-gradient-to-r from-[#a855f7] via-[#8b5cf6] to-[#7c3aed] p-4 text-left text-white shadow-[0_6px_0_#5b21b6,var(--sh)] transition hover:-translate-y-0.5 active:translate-y-0.5"
        >
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20">
            <AppIcon name="burst" size={32} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-lg leading-tight font-extrabold sm:text-xl">
                Kuis Acak Campuran
              </b>
              <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-extrabold">
                Level {selectedLevel} · Semua Mode
              </span>
            </div>
            <p className="mt-0.5 text-xs font-bold opacity-95 sm:text-sm">
              Uji semua kemampuan sekaligus dalam satu ronde acak!
              {mixedBest > 0 ? ` · Terbaik L${selectedLevel}: ${formatIdNumber(mixedBest)}` : ''}
            </p>
          </div>
        </button>
      </div>

      {/* Solo Game Cards */}
      <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3.5">
        {GAME_CATALOG.map((g, gIdx) => {
          const levelScore = player.mg?.[`${g.id}_l${selectedLevel}`] ?? 0;
          const overallScore = player.mg?.[g.id] ?? 0;
          const l1Done = (player.mg?.[`${g.id}_l1`] ?? 0) > 0;
          const l2Done = (player.mg?.[`${g.id}_l2`] ?? 0) > 0;
          const l3Done = (player.mg?.[`${g.id}_l3`] ?? 0) > 0;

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
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      l1Done
                        ? 'bg-[#dcfce7] text-[#15803d] dark:bg-[#14532d]/60 dark:text-[#86efac]'
                        : 'bg-[var(--soft)] opacity-60'
                    }`}
                  >
                    L1 {l1Done ? '✓' : ''}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      l2Done
                        ? 'bg-[#fef3c7] text-[#b45309] dark:bg-[#78350f]/60 dark:text-[#fde68a]'
                        : 'bg-[var(--soft)] opacity-60'
                    }`}
                  >
                    L2 {l2Done ? '✓' : ''}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      l3Done
                        ? 'bg-[#ede9fe] text-[#6d28d9] dark:bg-[#4c1d95]/60 dark:text-[#ddd6fe]'
                        : 'bg-[var(--soft)] opacity-60'
                    }`}
                  >
                    L3 {l3Done ? '✓' : ''}
                  </span>
                  {(levelScore > 0 || overallScore > 0) && (
                    <small className="ml-auto inline-flex items-center gap-1 text-xs font-extrabold text-[var(--gd)] tabular-nums dark:text-[#9ee067]">
                      <AppIcon name="trophy" size={13} />
                      <span>
                        {levelScore > 0
                          ? `L${selectedLevel}: ${formatIdNumber(levelScore)}`
                          : `Terbaik: ${formatIdNumber(overallScore)}`}
                      </span>
                    </small>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
