import { useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { playBeep, playSuccessFanfare } from '../lib/audio';
import {
  SURAHS,
  analyzeUnitWords,
  extractUnitAyahGroups,
  getNeighborUnit,
  getTranslationWordsForUnit,
  type MushafIndex,
} from '../lib/mushaf';
import {
  BOT_COLORS,
  formatIdNumber,
  getJuzProgress,
  getModeStars,
  getProgressKey,
  todayStr,
} from '../lib/progress';
import type {
  FunLevel,
  FunPlayMode,
  FunProgress,
  PlayerState,
  SurahDetailApi,
} from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';
import { MushafView } from './MushafView';

interface FunQuranViewProps {
  index: MushafIndex;
  player: PlayerState;
  avatarUid?: string | null;
  activeUnitId: number | null;
  onSelectUnit: (unitId: number | null, surahScope?: number) => void;
  selectedJuz?: number | null;
  onSelectJuz?: (juz: number | null) => void;
  selectedSurah?: number | null;
  onSelectSurah?: (surah: number | null) => void;
  surahScope: number;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onOpenGuide?: () => void;
}

function computeFunDurationSeconds(
  remainingWordCount: number,
  totalWordCount: number,
  mode: FunPlayMode,
): number {
  const secPerWord = mode === 't' ? 2.3 : 2.6;
  const isFull = remainingWordCount >= totalWordCount;
  const baseBuffer = isFull ? 18 : 12;
  const minFloor = isFull ? 40 : 25;
  return Math.max(minFloor, Math.round(baseBuffer + remainingWordCount * secPerWord));
}

function formatClockSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins <= 0) return `${rem}d`;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function FunQuranView({
  index,
  player,
  avatarUid,
  activeUnitId,
  onSelectUnit,
  selectedJuz: controlledSelectedJuz,
  onSelectJuz,
  selectedSurah: controlledSelectedSurah,
  onSelectSurah,
  surahScope,
  onUpdateProgress,
  onOpenGuide,
}: FunQuranViewProps) {
  const [browseMode, setBrowseMode] = useState<'j' | 's'>('j');
  const [localSelectedJuz, setLocalSelectedJuz] = useState<number | null>(null);
  const [localSelectedSurah, setLocalSelectedSurah] = useState<number | null>(null);
  const selectedJuz =
    controlledSelectedJuz !== undefined ? controlledSelectedJuz : localSelectedJuz;
  const setSelectedJuz = (juz: number | null) => {
    setLocalSelectedJuz(juz);
    onSelectJuz?.(juz);
  };
  const selectedSurah =
    controlledSelectedSurah !== undefined ? controlledSelectedSurah : localSelectedSurah;
  const setSelectedSurah = (surah: number | null) => {
    setLocalSelectedSurah(surah);
    onSelectSurah?.(surah);
  };
  const [searchQuery, setSearchQuery] = useState('');

  const [pos, setPos] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxRunCombo, setMaxRunCombo] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [options, setOptions] = useState<string[]>([]);
  const [badOptions, setBadOptions] = useState<Set<number>>(new Set());
  const [hintOptIdx, setHintOptIdx] = useState<number | null>(null);
  const [showMeaningHelper, setShowMeaningHelper] = useState(false);
  const [surahDetail, setSurahDetail] = useState<SurahDetailApi | null>(null);
  const [modalState, setModalState] = useState<
    'none' | 'win' | 'lose' | 'timeout' | 'confirm_reset'
  >('none');
  const [winSummary, setWinSummary] = useState<{
    stars: number;
    gain: number;
    score: number;
    mistakes: number;
    timeBonusScore: number;
    remainingSec: number;
    maxCombo: number;
    markedMemorized: boolean;
  } | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [totalTimerSec, setTotalTimerSec] = useState(0);
  const [timerArmed, setTimerArmed] = useState(false);
  const [floatingPoints, setFloatingPoints] = useState<string | null>(null);
  const [comboBanner, setComboBanner] = useState<string | null>(null);
  const comboTimerRef = useRef<number | null>(null);
  const floatingTimerRef = useRef<number | null>(null);
  const trContainerRef = useRef<HTMLDivElement | null>(null);
  const boardScrollRef = useRef<HTMLDivElement | null>(null);
  const [pageTurnDir, setPageTurnDir] = useState<'next' | 'prev'>('next');
  const [wrongWordKeys, setWrongWordKeys] = useState<string[]>([]);
  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    return () => {
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
      if (floatingTimerRef.current) window.clearTimeout(floatingTimerRef.current);
    };
  }, []);

  const mode: FunPlayMode = player.md || 'a';
  const level: FunLevel = player.ll || 2;
  const unit = activeUnitId ? index.units[activeUnitId] : null;

  const translationWords = useMemo(
    () => (unit ? getTranslationWordsForUnit(unit, index.translations) : []),
    [unit, index.translations],
  );

  // If Susun Arti is chosen on a page with no full ayah endings, fall back gracefully to 'a' like HTML em_(pg)
  const effectiveMode: FunPlayMode =
    mode === 't' && translationWords.length > 0 ? 't' : 'a';
  const targetWords = useMemo(
    () => (unit ? (effectiveMode === 't' ? translationWords : unit.W) : []),
    [unit, effectiveMode, translationWords],
  );
  const progressKey = unit ? getProgressKey(unit.id, effectiveMode, level) : '';

  const { wordLocations } = useMemo(
    () => (unit ? analyzeUnitWords(unit) : { wordLocations: [], ayahRefs: [] }),
    [unit],
  );

  const ayahLayout = useMemo(() => (unit ? extractUnitAyahGroups(unit) : null), [unit]);

  const wrongWordIndexSet = useMemo(() => {
    const s = new Set<number>();
    for (const k of wrongWordKeys) {
      if (k.startsWith('w:')) {
        const idx = Number(k.slice(2));
        if (Number.isInteger(idx) && idx >= 0) s.add(idx);
      }
    }
    return s;
  }, [wrongWordKeys]);

  const wordPool = useMemo(() => {
    if (!unit) return [];
    const set = new Set<string>();
    const prevId = getNeighborUnit(index, unit.id, -1, surahScope);
    const nextId = getNeighborUnit(index, unit.id, 1, surahScope);
    [prevId, unit.id, nextId].forEach((id) => {
      if (id && index.units[id]) {
        const list =
          effectiveMode === 't'
            ? getTranslationWordsForUnit(index.units[id], index.translations)
            : index.units[id].W;
        list.forEach((w) => set.add(w));
      }
    });
    return [...set];
  }, [index, unit, surahScope, effectiveMode]);

  useEffect(() => {
    if (!unit) {
      setTimerArmed(false);
      return;
    }
    const saved = player.prog[progressKey];
    const prevStars = player.lv[progressKey] ?? 0;
    const isCompletedReview = Boolean(prevStars > 0 && (!saved || saved.done === 1));

    let initPos = 0;
    if (isCompletedReview) {
      initPos = targetWords.length;
      setPos(targetWords.length);
      setHearts(saved?.h && saved.h > 0 ? saved.h : 5);
      setScore(saved?.st ?? 0);
      setMistakes(saved?.mis ?? 0);
      setCombo(saved?.cb ?? 0);
      setMaxRunCombo(saved?.cb ?? 0);
      setWrongWordKeys(saved?.w ?? []);
    } else if (saved) {
      const startP = Math.min(saved.p, Math.max(0, targetWords.length - 1));
      initPos = saved.p >= targetWords.length ? targetWords.length : startP;
      setPos(initPos);
      setHearts(saved.h > 0 ? saved.h : 5);
      setScore(saved.st);
      setMistakes(saved.mis);
      setCombo(saved.cb);
      setMaxRunCombo(saved.cb);
      setWrongWordKeys(saved.w ?? []);
    } else {
      initPos = 0;
      setPos(0);
      setHearts(5);
      setScore(0);
      setMistakes(0);
      setCombo(0);
      setMaxRunCombo(0);
      setWrongWordKeys([]);
    }

    const remaining = Math.max(1, targetWords.length - initPos);
    const dur = computeFunDurationSeconds(remaining, Math.max(1, targetWords.length), effectiveMode);
    setTotalTimerSec(dur);
    setTimeLeft(dur);
    setTimerArmed(level === 3 && initPos < targetWords.length);

    setHintsLeft(3);
    setModalState('none');
    setWinSummary(null);
    setBadOptions(new Set());
    setHintOptIdx(null);
    setComboBanner(null);
    setFloatingPoints(null);

    onUpdateProgress((prev) => ({ ...prev, cp: unit.id }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnitId, progressKey]);

  useEffect(() => {
    if (!unit) return;
    const selector =
      effectiveMode === 't' ? `[data-tr-idx="${pos}"]` : `[data-word-index="${pos}"]`;
    const container = effectiveMode === 't' ? trContainerRef.current : boardScrollRef.current;
    const activeEl = container?.querySelector(selector);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [unit, effectiveMode, pos]);

  useEffect(() => {
    if (!unit || !showMeaningHelper || effectiveMode !== 'a') return;
    const targetSurah = wordLocations[pos]?.surah ?? unit.s[0];
    if (!targetSurah || surahDetail?.nomor === targetSurah) return;

    fetch(`/api/surah/${targetSurah}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SurahDetailApi | null) => {
        if (d) setSurahDetail(d);
      })
      .catch(() => {});
  }, [unit, showMeaningHelper, effectiveMode, pos, wordLocations, surahDetail]);

  useEffect(() => {
    if (!unit || pos >= targetWords.length) {
      setOptions([]);
      return;
    }
    const correct = targetWords[pos];
    const set = new Set<string>([correct]);
    let tries = 0;
    while (set.size < 5 && tries < 300 && wordPool.length > 0) {
      set.add(wordPool[Math.floor(Math.random() * wordPool.length)]);
      tries++;
    }
    setOptions([...set].sort(() => Math.random() - 0.5));
    setBadOptions(new Set());
    setHintOptIdx(null);
  }, [unit, pos, targetWords, wordPool]);

  // Level 3 live countdown interval (pauses when modal open or unit complete)
  useEffect(() => {
    if (!unit || level !== 3 || !timerArmed || pos >= targetWords.length || modalState !== 'none') {
      return;
    }
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0) return 0;
        const next = prev - 1;
        if (next === 10 || (next > 0 && next <= 5)) {
          playBeep(Boolean(player.snd), next <= 3 ? 960 : 760, 0.05, 'sine');
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [unit, level, timerArmed, pos, targetWords.length, modalState, player.snd]);

  // Handle Level 3 timeout when timeLeft hits 0
  useEffect(() => {
    if (
      !unit ||
      level !== 3 ||
      !timerArmed ||
      pos >= targetWords.length ||
      modalState !== 'none' ||
      totalTimerSec <= 0 ||
      timeLeft > 0
    ) {
      return;
    }
    playBeep(Boolean(player.snd), 150, 0.45, 'sawtooth');
    setTimerArmed(false);
    onUpdateProgress((prev) => ({
      ...prev,
      bad: prev.bad + 1,
      prog: {
        ...prev.prog,
        [progressKey]: {
          p: 0,
          h: 5,
          st: 0,
          mis: 0,
          cb: 0,
          ...(wrongWordKeys.length > 0 ? { w: wrongWordKeys } : {}),
        },
      },
    }));
    setModalState('timeout');
  }, [
    unit,
    level,
    timerArmed,
    pos,
    targetWords.length,
    modalState,
    totalTimerSec,
    timeLeft,
    player.snd,
    progressKey,
    wrongWordKeys,
    onUpdateProgress,
  ]);

  const hiddenIndices = useMemo(() => {
    const s = new Set<number>();
    for (let i = pos; i < targetWords.length; i++) s.add(i);
    return s;
  }, [targetWords.length, pos]);

  const showTransientBanner = (text: string) => {
    setComboBanner(text);
    if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
    comboTimerRef.current = window.setTimeout(() => setComboBanner(null), 1100);
  };

  const handleTapOption = (optIndex: number) => {
    if (!unit || pos >= targetWords.length || modalState !== 'none' || badOptions.has(optIndex)) {
      return;
    }
    const chosen = options[optIndex];
    const expected = targetWords[pos];

    if (chosen === expected) {
      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxRunCombo, nextCombo);
      const feverMult = nextCombo >= 10 ? 2 : nextCombo >= 5 ? 1.5 : 1;
      const levelMult = level === 3 ? 1.3 : level === 2 ? 1.1 : 1;
      const gain = Math.round((10 + Math.min(nextCombo, 5) * 2) * feverMult * levelMult);
      const nextScore = score + gain;
      const nextPos = pos + 1;
      const nextHearts = nextCombo % 20 === 0 && hearts < 5 ? hearts + 1 : hearts;
      const comboBonusSec =
        level === 3 && nextPos < targetWords.length && nextCombo % 5 === 0
          ? nextCombo % 20 === 0
            ? 10
            : nextCombo % 10 === 0
              ? 6
              : 4
          : 0;

      if (comboBonusSec > 0) {
        const nextTimeLeft = timeLeft + comboBonusSec;
        setTimeLeft(nextTimeLeft);
        setTotalTimerSec((tot) => Math.max(tot, nextTimeLeft));
      }

      playBeep(Boolean(player.snd), 600 + Math.min(nextCombo, 20) * 20, 0.12, 'sine');
      setFloatingPoints(
        comboBonusSec > 0
          ? `+${gain} · +${comboBonusSec}d!`
          : nextCombo >= 10
            ? `+${gain} MEGA!`
            : nextCombo >= 5
              ? `+${gain} FEVER!`
              : `+${gain}`,
      );
      if (floatingTimerRef.current) window.clearTimeout(floatingTimerRef.current);
      floatingTimerRef.current = window.setTimeout(() => setFloatingPoints(null), 850);

      if (nextCombo === 10) {
        showTransientBanner(
          comboBonusSec > 0
            ? `MEGA COMBO x${nextCombo}! +${comboBonusSec}d Waktu`
            : `MEGA COMBO x${nextCombo}! (2x)`,
        );
      } else if (nextCombo === 5) {
        showTransientBanner(
          comboBonusSec > 0
            ? `FEVER x${nextCombo}! +${comboBonusSec}d Waktu`
            : `FEVER x${nextCombo}! (1.5x)`,
        );
      } else if (nextCombo % 5 === 0) {
        showTransientBanner(
          comboBonusSec > 0
            ? `Combo x${nextCombo}! +${comboBonusSec}d Waktu`
            : `Combo x${nextCombo}!`,
        );
      }

      setPos(nextPos);
      setCombo(nextCombo);
      setMaxRunCombo(nextMaxCombo);
      setScore(nextScore);
      setHearts(nextHearts);

      if (nextPos >= targetWords.length) {
        const timeBonusScore = level === 3 ? Math.round(timeLeft * 2) : 0;
        const finalScore = nextScore + timeBonusScore;
        const starsEarned = mistakes === 0 ? 3 : mistakes <= 3 ? 2 : 1;
        const prevStars = player.lv[progressKey] ?? 0;
        const speedCoins = level === 3 ? (timeLeft >= totalTimerSec * 0.35 ? 4 : 2) : 0;
        const coinsGain = (prevStars > 0 ? 1 : starsEarned * 5) + speedCoins;
        const finalWrong = mistakes === 0 ? [] : wrongWordKeys;
        const shouldMarkMemorized = effectiveMode === 'a' && (level === 2 || level === 3);
        if (mistakes === 0) {
          setWrongWordKeys([]);
        }
        setScore(finalScore);
        setTimerArmed(false);
        playSuccessFanfare(Boolean(player.snd));

        onUpdateProgress((prev) => {
          const prevHf = prev.hf ?? {};
          const existingHf = prevHf[unit.id];
          const nextHf = shouldMarkMemorized
            ? {
                ...prevHf,
                [unit.id]: {
                  s: 2 as const,
                  r: Math.max(1, (existingHf?.r ?? 0) + 1),
                  d: todayStr(),
                  ...(finalWrong.length > 0 ? { w: finalWrong } : {}),
                },
              }
            : prevHf;

          return {
            ...prev,
            ok: prev.ok + 1,
            bc: Math.max(prev.bc, nextCombo),
            coins: prev.coins + coinsGain,
            stars: prev.stars + finalScore,
            lv: { ...prev.lv, [progressKey]: Math.max(prevStars, starsEarned) },
            hf: nextHf,
            prog: {
              ...prev.prog,
              [progressKey]: {
                p: targetWords.length,
                h: nextHearts,
                st: finalScore,
                mis: mistakes,
                cb: nextCombo,
                done: 1,
                ...(finalWrong.length > 0 ? { w: finalWrong } : {}),
              },
            },
          };
        });

        setWinSummary({
          stars: starsEarned,
          gain: coinsGain,
          score: finalScore,
          mistakes,
          timeBonusScore,
          remainingSec: level === 3 ? timeLeft : 0,
          maxCombo: nextMaxCombo,
          markedMemorized: shouldMarkMemorized,
        });
        setModalState('win');
      } else {
        onUpdateProgress((prev) => ({
          ...prev,
          ok: prev.ok + 1,
          bc: Math.max(prev.bc, nextCombo),
          prog: {
            ...prev.prog,
            [progressKey]: {
              p: nextPos,
              h: nextHearts,
              st: nextScore,
              mis: mistakes,
              cb: nextCombo,
              ...(wrongWordKeys.length > 0 ? { w: wrongWordKeys } : {}),
            },
          },
        }));
      }
    } else {
      const nextBad = new Set(badOptions);
      nextBad.add(optIndex);
      setBadOptions(nextBad);

      playBeep(Boolean(player.snd), 180, 0.24, 'square');
      const nextHearts = hearts - 1;
      const nextMistakes = mistakes + 1;
      const wordKey = `w:${pos}`;
      const nextWrong = !wrongWordKeys.includes(wordKey)
        ? [...wrongWordKeys, wordKey]
        : wrongWordKeys;

      setHearts(nextHearts);
      setCombo(0);
      setMistakes(nextMistakes);
      if (nextWrong !== wrongWordKeys) {
        setWrongWordKeys(nextWrong);
      }

      if (nextHearts <= 0) {
        setTimerArmed(false);
        playBeep(Boolean(player.snd), 150, 0.45, 'sawtooth');
        onUpdateProgress((prev) => ({
          ...prev,
          bad: prev.bad + 1,
          prog: {
            ...prev.prog,
            [progressKey]: {
              p: 0,
              h: 5,
              st: 0,
              mis: 0,
              cb: 0,
              ...(nextWrong.length > 0 ? { w: nextWrong } : {}),
            },
          },
        }));
        setModalState('lose');
      } else {
        onUpdateProgress((prev) => ({
          ...prev,
          bad: prev.bad + 1,
          prog: {
            ...prev.prog,
            [progressKey]: {
              p: pos,
              h: nextHearts,
              st: score,
              mis: nextMistakes,
              cb: 0,
              ...(nextWrong.length > 0 ? { w: nextWrong } : {}),
            },
          },
        }));
      }
    }
  };

  const handleHint = () => {
    if (!unit || hintsLeft <= 0 || pos >= targetWords.length || modalState !== 'none') return;
    const correctIdx = options.indexOf(targetWords[pos]);
    if (correctIdx >= 0) {
      setHintsLeft(hintsLeft - 1);
      setHintOptIdx(correctIdx);
      playBeep(Boolean(player.snd), 720, 0.1, 'sine');
    }
  };

  // Keyboard shortcuts (1-5 to select option, H for hint) on Desktop
  const latestActionRef = useRef({
    canPlay: false,
    optionsCount: 0,
    onTap: (_i: number) => {},
    onHint: () => {},
  });
  latestActionRef.current = {
    canPlay: Boolean(unit && pos < targetWords.length && modalState === 'none'),
    optionsCount: options.length,
    onTap: handleTapOption,
    onHint: handleHint,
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
      if (!latestActionRef.current.canPlay) return;
      const num = Number(e.key);
      if (num >= 1 && num <= 5 && num <= latestActionRef.current.optionsCount) {
        e.preventDefault();
        latestActionRef.current.onTap(num - 1);
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        latestActionRef.current.onHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resetCurrentLevel = (clearWrongMarks = false) => {
    if (!unit) return;
    const keptWrong = clearWrongMarks ? [] : wrongWordKeys;
    if (clearWrongMarks) {
      setWrongWordKeys([]);
    }
    onUpdateProgress((prev) => ({
      ...prev,
      prog: {
        ...prev.prog,
        [progressKey]: {
          p: 0,
          h: 5,
          st: 0,
          mis: 0,
          cb: 0,
          ...(keptWrong.length > 0 ? { w: keptWrong } : {}),
        },
      },
    }));
    const dur = computeFunDurationSeconds(
      Math.max(1, targetWords.length),
      Math.max(1, targetWords.length),
      effectiveMode,
    );
    setTotalTimerSec(dur);
    setTimeLeft(dur);
    setTimerArmed(level === 3 && targetWords.length > 0);

    setPos(0);
    setHearts(5);
    setScore(0);
    setMistakes(0);
    setCombo(0);
    setMaxRunCombo(0);
    setHintsLeft(3);
    setBadOptions(new Set());
    setHintOptIdx(null);
    setWinSummary(null);
    setModalState('none');
  };

  const clearWrongMarksOnly = () => {
    if (!unit) return;
    setWrongWordKeys([]);
    onUpdateProgress((prev) => {
      const existing = prev.prog[progressKey];
      if (!existing) return prev;
      const nextEntry: FunProgress = {
        p: existing.p,
        h: existing.h,
        st: existing.st,
        mis: existing.mis,
        cb: existing.cb,
        ...(existing.done === 1 ? { done: 1 } : {}),
      };
      return {
        ...prev,
        prog: {
          ...prev.prog,
          [progressKey]: nextEntry,
        },
      };
    });
  };

  const renderModeAndLevelSelector = () => (
    <section className="ac-card space-y-2.5 !p-3" aria-label="Pilih mode dan level permainan">
      {/* Row 1: Mode (Susun Ayat vs Susun Arti) */}
      <div data-tour="fun-mode" className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-extrabold tracking-wide opacity-85 sm:text-sm">
            1. Pilih Cara Main
          </span>
          <span className="rounded-full bg-[var(--soft)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--gd)] dark:text-[#9ee067]">
            {mode === 'a' ? 'Mode Arab' : 'Mode Arti'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={mode === 'a'}
            onClick={() => onUpdateProgress((p) => ({ ...p, md: 'a' }))}
            className={`cursor-pointer rounded-2xl border-2 px-2.5 py-2 text-center transition duration-150 active:translate-y-0.5 ${
              mode === 'a'
                ? 'border-white/55 bg-gradient-to-b from-[#92d034] to-[#7cb518] text-white shadow-[0_3px_0_#5b8f0c]'
                : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
            }`}
          >
            <b className="block text-[16px] leading-tight font-extrabold">Susun Ayat</b>
            <small className="mt-0.5 block text-xs leading-tight font-bold opacity-90">
              Kata Arab mushaf
            </small>
          </button>

          <button
            type="button"
            aria-pressed={mode === 't'}
            onClick={() => onUpdateProgress((p) => ({ ...p, md: 't' }))}
            className={`cursor-pointer rounded-2xl border-2 px-2.5 py-2 text-center transition duration-150 active:translate-y-0.5 ${
              mode === 't'
                ? 'border-white/55 bg-gradient-to-b from-[#63b2f2] to-[#3b82f6] text-white shadow-[0_3px_0_#2563eb]'
                : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
            }`}
          >
            <b className="block text-[16px] leading-tight font-extrabold">Susun Arti</b>
            <small className="mt-0.5 block text-xs leading-tight font-bold opacity-90">
              Terjemah per kata
            </small>
          </button>
        </div>
      </div>

      {/* Row 2: Level (Level 1 vs Level 2 vs Level 3) */}
      <div data-tour="fun-level" className="space-y-1.5 border-t border-black/8 pt-2 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-extrabold tracking-wide opacity-85 sm:text-sm">
            2. Pilih Level
          </span>
          <span className="rounded-full bg-[var(--soft)] px-2 py-0.5 text-[11px] font-extrabold opacity-85">
            {level === 1 ? 'Ada bayangan' : level === 2 ? 'Tanpa bayangan' : 'Timer otomatis'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            aria-pressed={level === 1}
            onClick={() => onUpdateProgress((p) => ({ ...p, ll: 1 }))}
            className={`cursor-pointer rounded-xl border-2 px-2 py-1.5 text-center transition duration-150 active:translate-y-0.5 ${
              level === 1
                ? 'border-white/55 bg-gradient-to-b from-[#4ade80] to-[#22c55e] text-white shadow-[0_2px_0_#15803d]'
                : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
            }`}
          >
            <b className="block text-xs leading-tight font-extrabold sm:text-[13px]">
              L1 · Mudah
            </b>
            <small className="mt-0.5 block text-[10px] leading-tight font-bold opacity-90">
              Ada bayangan
            </small>
          </button>

          <button
            type="button"
            aria-pressed={level === 2}
            onClick={() => onUpdateProgress((p) => ({ ...p, ll: 2 }))}
            className={`cursor-pointer rounded-xl border-2 px-2 py-1.5 text-center transition duration-150 active:translate-y-0.5 ${
              level === 2
                ? 'border-white/55 bg-gradient-to-b from-[#ffb840] to-[#f59e0b] text-white shadow-[0_2px_0_#c27a06]'
                : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
            }`}
          >
            <b className="block text-xs leading-tight font-extrabold sm:text-[13px]">
              L2 · Seru
            </b>
            <small className="mt-0.5 block text-[10px] leading-tight font-bold opacity-90">
              Tanpa bayangan
            </small>
          </button>

          <button
            type="button"
            aria-pressed={level === 3}
            onClick={() => onUpdateProgress((p) => ({ ...p, ll: 3 }))}
            className={`cursor-pointer rounded-xl border-2 px-2 py-1.5 text-center transition duration-150 active:translate-y-0.5 ${
              level === 3
                ? 'border-white/55 bg-gradient-to-b from-[#a855f7] to-[#7c3aed] text-white shadow-[0_2px_0_#5b21b6]'
                : 'border-black/8 bg-[var(--soft)] text-[var(--ink)] hover:-translate-y-0.5 dark:border-white/12'
            }`}
          >
            <b className="block text-xs leading-tight font-extrabold sm:text-[13px]">
              L3 · Kilat
            </b>
            <small className="mt-0.5 block text-[10px] leading-tight font-bold opacity-90">
              Pakai timer
            </small>
          </button>
        </div>
      </div>
    </section>
  );

  // --- ACTIVE GAMEPLAY SCREEN ---
  if (unit) {
    const firstSurah = SURAHS[unit.s[0] - 1];
    const prevId = getNeighborUnit(index, unit.id, -1, surahScope);
    const nextId = getNeighborUnit(index, unit.id, 1, surahScope);
    const currentLoc = wordLocations[pos];
    const activeMeaning =
      showMeaningHelper && currentLoc && surahDetail?.nomor === currentLoc.surah
        ? surahDetail.ayat.find((a) => a.nomorAyat === currentLoc.ayah)?.teksIndonesia ?? ''
        : '';

    let trCursor = 0;

    const goToFunPage = (targetId: number, dir: 'next' | 'prev') => {
      if (!targetId) return;
      setPageTurnDir(dir);
      onSelectUnit(targetId, surahScope);
    };

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        {/* Top bar (Mushaf RTL page navigation: ‹ next on left, › prev on right) */}
        <div className="flex flex-none items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            data-tour="fun-play-exit"
            onClick={() => onSelectUnit(null)}
            aria-label="Keluar"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10 sm:!text-lg"
          >
            ✕
          </button>
          <button
            type="button"
            data-tour="fun-play-nav"
            disabled={!nextId}
            onClick={() => nextId && goToFunPage(nextId, 'next')}
            aria-label="Halaman berikutnya"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10 sm:!text-lg"
          >
            ‹
          </button>
          <div className="min-w-0 flex-1 space-y-0.5 text-center leading-tight">
            <b className="block truncate text-[16px] leading-tight font-extrabold sm:text-[18px]">
              {firstSurah?.id ?? ''}
              {unit.s.length > 1 ? ' +' : ''}
            </b>
            <span className="font-uth block text-[21px] leading-[1.25] sm:text-[23px]">
              {firstSurah?.arShort}
            </span>
            <small className="block truncate text-[12px] font-extrabold opacity-90 tabular-nums sm:text-sm">
              Juz {unit.j} · {unit.hl} · {effectiveMode === 't' ? 'Arti ' : ''}L{level}
              {level === 3 && pos < targetWords.length
                ? ` · ${targetWords.length} kata`
                : ''}
            </small>
          </div>
          <button
            type="button"
            disabled={!prevId}
            onClick={() => prevId && goToFunPage(prevId, 'prev')}
            aria-label="Halaman sebelumnya"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10 sm:!text-lg"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => onUpdateProgress((p) => ({ ...p, snd: p.snd ? 0 : 1 }))}
            aria-label="Suara"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10 sm:!text-lg"
          >
            <AppIcon name={player.snd ? 'spk' : 'mute'} size={19} />
          </button>
          {onOpenGuide && (
            <button
              type="button"
              data-tour="gameplay-help"
              onClick={onOpenGuide}
              aria-label="Petunjuk penggunaan"
              className="ac-sq !h-9 !w-9 sm:!h-10 sm:!w-10"
            >
              <HelpCircle size={19} />
            </button>
          )}
        </div>

        {/* HUD Bar */}
        <div className="flex flex-none flex-col gap-1 px-1 font-extrabold">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-0.5" aria-label={`Nyawa: ${hearts}`}>
              {Array.from({ length: 5 }, (_, i) => (
                <AppIcon key={i} name={i < hearts ? 'heart' : 'heart0'} size={17} />
              ))}
            </span>
            <div className="ac-bar h-[13px] flex-1 border-2 border-white/80">
              <i style={{ width: `${(pos / Math.max(1, targetWords.length)) * 100}%` }} />
            </div>
            {combo >= 2 && (
              <span
                className={`ac-pill !px-2 !py-0.5 !text-xs tabular-nums ${
                  combo >= 5
                    ? '!bg-gradient-to-b !from-[#ffb840] !to-[#f97316] !text-white'
                    : '!bg-[#fff0b3] !text-[#9a3412]'
                }`}
                title={`Combo beruntun x${combo}`}
              >
                <AppIcon name="fire" size={14} /> x{combo}
              </span>
            )}
            {level === 3 && pos < targetWords.length && (
              <span
                className={`ac-pill !px-2.5 !py-0.5 !text-xs tabular-nums sm:!text-sm ${
                  timeLeft <= 15
                    ? 'animate-pulse !border-[#fca5a5] !bg-[#fee2e2] !text-[#b91c1c]'
                    : '!bg-[#ede9fe] !text-[#5b21b6] dark:!bg-[#4c1d95]/70 dark:!text-[#ede9fe]'
                }`}
                title="Sisa waktu Level 3 (timer otomatis)"
              >
                <AppIcon name="timer" size={15} />
                <span>{formatClockSeconds(timeLeft)}</span>
              </span>
            )}
            <span className="ac-pill !px-2.5 !py-0.5 !text-sm tabular-nums">
              <AppIcon name="star" size={16} /> {formatIdNumber(score)}
            </span>
            <button
              type="button"
              data-tour="fun-play-reset"
              onClick={() => setModalState('confirm_reset')}
              aria-label="Reset halaman"
              className="cursor-pointer rounded-full border-0 bg-[var(--r)] px-2.5 py-0.5 text-base font-extrabold text-white shadow-[0_3px_0_#b3282d]"
            >
              ↻
            </button>
          </div>

          {level === 3 && pos < targetWords.length && totalTimerSec > 0 && (
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    timeLeft <= 15
                      ? 'bg-[#ef4444]'
                      : timeLeft <= totalTimerSec * 0.4
                        ? 'bg-[#f59e0b]'
                        : 'bg-[#8b5cf6]'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, (timeLeft / totalTimerSec) * 100))}%`,
                  }}
                />
              </div>
              <span className="text-[11px] font-extrabold opacity-75 tabular-nums">
                {pos}/{targetWords.length} kata
              </span>
            </div>
          )}
        </div>

        {/* Mushaf / Susun Arti Board + Desktop Right Tray */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-4 lg:overflow-hidden">
          <div className="relative min-h-0 flex-1 lg:col-span-7 lg:h-full">
            {comboBanner && (
              <div
                aria-live="polite"
                className="animate-word-pop pointer-events-none absolute left-1/2 top-2.5 z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-white bg-gradient-to-b from-[#ffb840] to-[#f97316] px-4 py-1 text-base font-extrabold text-white shadow-[0_4px_0_#c2410c,0_8px_16px_rgba(0,0,0,0.2)] sm:text-lg"
              >
                <AppIcon name="fire" size={20} />
                <span>{comboBanner}</span>
              </div>
            )}

            <div
              key={`${unit.id}-${pageTurnDir}`}
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                swipeStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  t: Date.now(),
                };
              }}
              onTouchEnd={(e) => {
                const start = swipeStartRef.current;
                swipeStartRef.current = null;
                if (!start || e.changedTouches.length !== 1) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                const dt = Date.now() - start.t;
                if (dt < 650 && Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.6) {
                  if (dx > 0 && nextId) goToFunPage(nextId, 'next');
                  else if (dx < 0 && prevId) goToFunPage(prevId, 'prev');
                }
              }}
              className={`flex h-full min-h-0 flex-col overflow-hidden ${
                pageTurnDir === 'next' ? 'animate-page-next' : 'animate-page-prev'
              }`}
            >

            {effectiveMode === 'a' ? (
              <MushafView
                unit={unit}
                basmalah={index.basmalah}
                wordLocations={wordLocations}
                hiddenWordIndices={hiddenIndices}
                activeWordIndex={pos < targetWords.length ? pos : null}
                ghostMode={level === 1}
                wrongWordIndices={wrongWordIndexSet}
                scrollRef={boardScrollRef}
                className="h-full"
              />
            ) : (
              <div className="ac-page flex h-full min-h-0 flex-col overflow-hidden !p-2 sm:!p-2.5">
                <div
                  ref={trContainerRef}
                  className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-1.5 py-1.5 sm:px-2.5"
                >
                {wrongWordIndexSet.size > 0 && (
                  <div
                    role="note"
                    className="flex items-center gap-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] px-3 py-1.5 text-xs font-extrabold text-[#991b1b] dark:border-[#991b1b]/60 dark:bg-[#7f1d1d]/25 dark:text-[#fecaca]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-full bg-[#e5484d]"
                    />
                    <span>
                      {wrongWordIndexSet.size} kata bertanda merah pernah keliru sebelumnya
                    </span>
                  </div>
                )}

                {ayahLayout?.items.map((item, idx) => {
                  if (item.type === 'banner') {
                    const sm = SURAHS[item.surah - 1];
                    return (
                      <div
                        key={`tban-${idx}`}
                        className="flex items-center justify-between rounded-xl px-3 py-1.5 text-white"
                        style={{
                          background: 'linear-gradient(#8fd14f, #5fb63a)',
                          border: '2px solid rgba(255,255,255,0.55)',
                          boxShadow: '0 3px 0 #3f8f2a',
                        }}
                      >
                        <span className="text-sm font-extrabold">
                          {sm?.no}. {sm?.id}
                        </span>
                        <span className="font-uth text-[24px] leading-none sm:text-[26px]">
                          {sm?.arBanner}
                        </span>
                      </div>
                    );
                  }

                  if (item.type === 'basmalah') {
                    return (
                      <div
                        key={`tbis-${idx}`}
                        className="font-uth text-center text-[24px] leading-[1.95] text-[#5b8f0c] sm:text-[26px] dark:text-[#9ee067]"
                        dir="rtl"
                      >
                        {index.basmalah}
                      </div>
                    );
                  }

                  const g = ayahLayout.groups[item.groupIndex];
                  const trText = g.ayah > 0 ? index.translations[g.surah - 1]?.[g.ayah - 1] ?? '' : '';
                  const trTokens = trText ? trText.split(' ').filter(Boolean) : [];

                  return (
                    <div key={`tg-${idx}`} className="tm-ayah-block">
                      <div className="tm-ar">
                        {g.words.join(' ')}{' '}
                        {g.ayah > 0 && (
                          <span
                            className="font-display inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border-2 text-[13px] font-extrabold tabular-nums align-middle"
                            style={{
                              borderColor: 'var(--gold)',
                              background: 'radial-gradient(#fffdf2, #fff0bd)',
                              color: '#8a5c00',
                            }}
                          >
                            {g.ayah}
                          </span>
                        )}
                      </div>

                      {g.ayah > 0 && (
                        <div className="tm-tr">
                          {trTokens.map((w) => {
                            const wIdx = trCursor++;
                            const isRevealed = wIdx < pos;
                            const isActive = wIdx === pos;
                            const isWrongWord = wrongWordIndexSet.has(wIdx);
                            if (isRevealed) {
                              return (
                                <span
                                  key={wIdx}
                                  className={`animate-word-pop ${
                                    isWrongWord
                                      ? 'rounded-md bg-[#fee2e2] px-1 text-[#b91c1c] ring-1 ring-[#ef4444]/65 dark:bg-[#7f1d1d]/45 dark:text-[#fecaca]'
                                      : 'text-[var(--ink)]'
                                  }`}
                                >
                                  {w}
                                </span>
                              );
                            }
                            return (
                              <span
                                key={wIdx}
                                data-tr-idx={wIdx}
                                className={`tr-slot ${level === 1 ? 'tr-slot--ghost' : ''} ${
                                  isActive ? 'tr-slot--active' : ''
                                } ${isWrongWord ? 'tr-slot--wrong' : ''}`}
                              >
                                {w}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Right Column on Desktop: Meaning Helper + Word Choice / Completed Tray */}
          <div className="contents lg:col-span-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:justify-start lg:overflow-y-auto lg:pr-0.5">
            <div className="contents lg:my-auto lg:flex lg:flex-col lg:gap-3">
              {/* Optional Meaning Helper (only in Susun Ayat when user clicks Arti button) */}
              {effectiveMode === 'a' && showMeaningHelper && currentLoc && pos < targetWords.length && (
                <div className="ac-card flex-none !p-3 text-sm">
                  <b className="block text-xs text-[var(--gd)] dark:text-[#9ee067]">
                    Terjemah {SURAHS[currentLoc.surah - 1]?.id} ayat {currentLoc.ayah}:
                  </b>
                  <p className="font-body mt-0.5 leading-relaxed">
                    {activeMeaning ||
                      index.translations[currentLoc.surah - 1]?.[currentLoc.ayah - 1] ||
                      'Memuat terjemahan Bahasa Indonesia…'}
                  </p>
                </div>
              )}

              {pos >= targetWords.length && targetWords.length > 0 ? (
                <section className="ac-tray flex-none space-y-2.5 !p-3.5 text-center">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 3 }, (_, i) => (
                        <AppIcon
                          key={i}
                          name={i < (player.lv[progressKey] ?? 3) ? 'star' : 'star0'}
                          size={24}
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-xs font-extrabold text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]">
                      <AppIcon name="check" size={14} />
                      <span>
                        {player.hf[unit.id]?.s === 2 ? 'Halaman Teruji · Sudah Hafal' : 'Halaman Teruji'}
                      </span>
                    </span>
                  </div>

                  <p className="text-left text-xs font-bold leading-snug opacity-85 sm:text-sm">
                    Semua ayat tetap ditampilkan agar kamu bisa muroja’ah. Ketuk Reset jika ingin mengulang tes dari awal.
                  </p>

                  {wrongWordIndexSet.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#fca5a5] bg-[#fef2f2] px-3 py-2 text-left text-xs font-extrabold text-[#991b1b] dark:border-[#991b1b]/60 dark:bg-[#7f1d1d]/25 dark:text-[#fecaca]">
                      <span>{wrongWordIndexSet.size} kata bertanda merah pernah keliru</span>
                      <button
                        type="button"
                        onClick={clearWrongMarksOnly}
                        className="cursor-pointer rounded-lg bg-white/80 px-2 py-0.5 text-xs font-extrabold text-[#991b1b] underline dark:bg-black/25 dark:text-[#fecaca]"
                      >
                        Hapus Tanda
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModalState('confirm_reset')}
                      className="ac-btn ac-btn--orange col-span-2 w-full !min-h-11 !text-sm sm:!text-base"
                    >
                      <AppIcon name="repeat" size={17} />
                      <span>Reset &amp; Tes Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectUnit(null)}
                      className={`ac-btn ac-btn--blue !min-h-10 !text-xs sm:!text-sm ${
                        nextId > 0 ? '' : 'col-span-2'
                      }`}
                    >
                      Menu
                    </button>
                    {nextId > 0 && (
                      <button
                        type="button"
                        onClick={() => goToFunPage(nextId, 'next')}
                        className="ac-btn !min-h-10 !text-xs sm:!text-sm"
                      >
                        Lanjut ›
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                /* Word Choice Tray + Boosters */
                <section className="ac-tray flex-none space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">Ketuk kata berikutnya</span>
                      {floatingPoints && (
                        <span className="animate-word-pop text-sm font-extrabold text-[#f59e0b]">
                          {floatingPoints}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {effectiveMode === 'a' && (
                        <button
                          type="button"
                          data-tour="fun-play-arti"
                          onClick={() => setShowMeaningHelper((v) => !v)}
                          className="ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs"
                        >
                          <AppIcon name={showMeaningHelper ? 'eyeoff' : 'eye'} size={15} /> Arti
                        </button>
                      )}
                      <button
                        type="button"
                        data-tour="fun-play-hint"
                        disabled={hintsLeft <= 0}
                        onClick={handleHint}
                        className="ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs disabled:opacity-50"
                        title="Sorot kata jawaban yang benar (pintasan: H)"
                      >
                        <AppIcon name="bulb" size={15} /> {hintsLeft}
                      </button>
                    </div>
                  </div>

                  <div
                    data-tour="fun-play-choices"
                    className="flex flex-wrap justify-center gap-2.5"
                    dir={effectiveMode === 't' ? 'ltr' : 'rtl'}
                  >
                    {options.map((word, idx) => {
                      const isBad = badOptions.has(idx);
                      const isHinted = hintOptIdx === idx;
                      return (
                        <button
                          key={`${pos}-${idx}-${word}`}
                          type="button"
                          disabled={isBad}
                          onClick={() => handleTapOption(idx)}
                          className={`ac-opt relative ${effectiveMode === 't' ? 'ac-opt--tr' : ''} ${
                            isBad ? 'animate-shake bad opacity-45' : ''
                          } ${isHinted ? 'hint' : ''}`}
                        >
                          <span>{word}</span>
                          <span
                            aria-hidden="true"
                            className="font-display pointer-events-none hidden lg:ml-1.5 lg:inline-block lg:rounded-full lg:bg-black/8 lg:px-1.5 lg:text-[11px] lg:font-extrabold lg:opacity-60 dark:lg:bg-white/15"
                          >
                            {idx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>

        {/* Modals */}
        {modalState === 'confirm_reset' && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="ac-card w-[min(360px,100%)] !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
              <h2 className="text-2xl font-extrabold">Reset &amp; tes ulang?</h2>
              <p className="mt-1 text-sm font-bold opacity-80">
                Susunan ayat di halaman ini akan dimulai ulang dari awal agar kamu bisa tes hafalan lagi.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalState('none')}
                  className="ac-btn ac-btn--blue !min-h-11 !text-base"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => resetCurrentLevel(false)}
                  className="ac-btn ac-btn--red !min-h-11 !text-base"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}

        {modalState === 'win' && winSummary && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
            {Array.from({ length: 36 }, (_, i) => (
              <i
                key={i}
                className="confetti-piece"
                style={{
                  left: `${(i * 2.8) % 100}%`,
                  background: BOT_COLORS[i % BOT_COLORS.length],
                  animationDelay: `${(i % 7) * 0.12}s`,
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
                  size={90}
                />
              </div>
              <h2 className="mt-1 text-[32px] font-extrabold">
                Hebat{player.name ? `, ${player.name}` : ''}!
              </h2>
              <div className="flex justify-center gap-1 py-1">
                {Array.from({ length: 3 }, (_, i) => (
                  <AppIcon key={i} name={i < winSummary.stars ? 'star' : 'star0'} size={38} />
                ))}
              </div>
              <p className="mt-1 font-extrabold opacity-85">
                {firstSurah?.id} · {unit.hl} · Level {level}
              </p>
              <p className="mt-1 flex flex-wrap items-center justify-center gap-3 font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="star" size={18} /> {formatIdNumber(winSummary.score)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="coin" size={18} /> +{winSummary.gain}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="fire" size={18} /> x{winSummary.maxCombo}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="cross" size={18} /> {winSummary.mistakes}
                </span>
              </p>
              {winSummary.markedMemorized && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-extrabold text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]">
                  <AppIcon name="check" size={14} />
                  <span>Halaman ini otomatis ditandai Sudah Hafal!</span>
                </p>
              )}
              {level === 3 && winSummary.timeBonusScore > 0 && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#ede9fe] px-3 py-1 text-xs font-extrabold text-[#5b21b6] tabular-nums dark:bg-[#4c1d95]/60 dark:text-[#ede9fe]">
                  <AppIcon name="timer" size={14} />
                  <span>
                    Sisa waktu {formatClockSeconds(winSummary.remainingSec)} (+
                    {formatIdNumber(winSummary.timeBonusScore)} bonus poin)
                  </span>
                </p>
              )}
              <div className="mt-4 space-y-2.5">
                {nextId > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectUnit(nextId, surahScope)}
                    className="ac-btn w-full"
                  >
                    Lanjut ›
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalState('none')}
                  className="ac-btn ac-btn--blue w-full"
                >
                  Lihat Halaman
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => resetCurrentLevel(false)}
                    className="ac-btn ac-btn--orange !min-h-11 !text-sm"
                  >
                    Reset &amp; Ulangi
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectUnit(null)}
                    className="ac-btn ac-btn--blue !min-h-11 !text-sm"
                  >
                    Menu
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {(modalState === 'lose' || modalState === 'timeout') && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="ac-card w-[min(360px,100%)] !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
              <div className="flex justify-center">
                <AppIcon name={modalState === 'timeout' ? 'timer' : 'hbrk'} size={48} />
              </div>
              <h2 className="mt-1 text-[28px] font-extrabold sm:text-[30px]">
                {modalState === 'timeout' ? 'Waktu Habis!' : 'Yah, nyawa habis!'}
              </h2>
              <p className="mt-1 text-sm font-bold opacity-85">
                {modalState === 'timeout'
                  ? `Berhasil menyusun ${pos} dari ${targetWords.length} kata. Ayo coba lagi lebih cepat!`
                  : 'Tenang, ayo coba lagi ya. Kata yang keliru sudah ditandai merah!'}
              </p>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => resetCurrentLevel(false)}
                  className="ac-btn w-full"
                >
                  Coba lagi
                </button>
                <button
                  type="button"
                  onClick={() => onSelectUnit(null)}
                  className="ac-btn ac-btn--blue w-full"
                >
                  Keluar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- SURAH DETAIL SEGMENTS (NO TAFSIR BUTTON HERE) ---
  if (selectedSurah !== null) {
    const surahMeta = SURAHS[selectedSurah - 1];
    const segIds = index.surahSegments[selectedSurah] ?? [];
    const doneCount = segIds.filter((id) => getModeStars(player.lv, id, mode, level) > 0).length;

    return (
      <div className="space-y-3">
        <div className="sticky top-[58px] z-20 flex items-center justify-between gap-2 rounded-[20px] border-2 border-white/75 bg-[var(--card)]/95 px-2.5 py-2 shadow-sm backdrop-blur-md sm:top-[66px] lg:top-[76px] dark:border-white/15">
          <button type="button" onClick={() => setSelectedSurah(null)} className="ac-sq !h-10 !w-10">
            ←
          </button>
          <div className="min-w-0 flex-1 text-center">
            <b className="block truncate text-base leading-tight font-extrabold sm:text-lg">
              {surahMeta.no}. {surahMeta.id}
            </b>
            <small className="block truncate text-[13px] font-extrabold opacity-85 tabular-nums sm:text-sm">
              Juz {index.surahFirstJuz[selectedSurah]} · {doneCount}/{segIds.length} bagian
            </small>
          </div>
          <span className="font-uth shrink-0 text-[22px] leading-none sm:text-[24px]">
            {surahMeta.arShort}
          </span>
        </div>

        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-4">
          <section className="ac-hero text-center lg:col-span-5 lg:flex lg:flex-col lg:items-center lg:justify-center">
            <span className="font-uth block text-[26px] leading-[1.5] sm:text-[28px]">
              {surahMeta.arShort}
            </span>
            <h2 className="text-[26px] font-extrabold text-white">{surahMeta.id}</h2>
            <small className="text-[13px] font-extrabold opacity-95 tabular-nums sm:text-sm">
              {surahMeta.arti} · {surahMeta.ayat} ayat · Juz {index.surahFirstJuz[selectedSurah]} ·{' '}
              {doneCount}/{segIds.length} bagian
            </small>
          </section>

          <div className="lg:col-span-7">{renderModeAndLevelSelector()}</div>
        </div>

        <div className="grid grid-cols-3 gap-3 lg:grid-cols-5 lg:gap-3.5 xl:grid-cols-6">
          {segIds.map((segId, idx) => {
            const u = index.units[segId];
            const hasTr = getTranslationWordsForUnit(u, index.translations).length > 0;
            const effMode: FunPlayMode = mode === 't' && hasTr ? 't' : 'a';
            const key = getProgressKey(segId, effMode, level);
            const st = player.lv[key] ?? 0;
            const prog = player.prog[key];
            const isInProgress = Boolean(prog && !prog.done && prog.p > 0);
            const wrongCount = prog?.w?.filter((k) => k.startsWith('w:')).length ?? 0;
            const totalW =
              effMode === 't'
                ? getTranslationWordsForUnit(u, index.translations).length
                : u.W.length;
            const ayNums = u.L.flatMap((l) =>
              l[0] === 2 ? (l.slice(3).filter((x) => typeof x === 'number') as number[]) : [],
            );

            return (
              <button
                key={segId}
                type="button"
                data-tour={idx === 0 ? 'fun-first-card' : undefined}
                onClick={() => onSelectUnit(segId, selectedSurah)}
                className={`ac-jz grid gap-0.5 hover:-translate-y-0.5 ${
                  st ? 'dn' : isInProgress ? 'ip' : ''
                }`}
              >
                <small className="text-xs font-bold opacity-80">Bagian</small>
                <b className="text-[30px] leading-none font-extrabold tabular-nums">{idx + 1}</b>
                <span className="flex justify-center gap-0.5 py-0.5">
                  {Array.from({ length: 3 }, (_, i) => (
                    <AppIcon key={i} name={i < st ? 'star' : 'star0'} size={17} />
                  ))}
                </span>
                <small className="text-xs font-bold opacity-85 tabular-nums">
                  {ayNums.length
                    ? `Ayat ${ayNums[0]}${ayNums.length > 1 ? `–${ayNums[ayNums.length - 1]}` : ''}`
                    : u.hl}
                </small>
                {level === 3 && (
                  <small className="inline-flex items-center justify-center gap-0.5 text-[11px] font-extrabold text-[#6d28d9] tabular-nums dark:text-[#ddd6fe]">
                    <AppIcon name="timer" size={12} />
                    <span>{formatClockSeconds(computeFunDurationSeconds(totalW, totalW, effMode))}</span>
                  </small>
                )}
                {wrongCount > 0 && (
                  <small className="text-xs font-extrabold text-[#dc2626] dark:text-[#fca5a5]">
                    {wrongCount} kata keliru
                  </small>
                )}
                {!st && isInProgress && prog && (
                  <div className="ac-bar mt-1 !h-2">
                    <i style={{ width: `${(prog.p / Math.max(1, totalW)) * 100}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- JUZ LEVEL LIST ---
  if (selectedJuz !== null) {
    const [done, total] = getJuzProgress(index, player.lv, selectedJuz, mode, level);
    const ids = index.juzLevels[selectedJuz] ?? [];

    const startSurah = index.juzStarts[selectedJuz - 1][0];
    const endSurah =
      selectedJuz < 30
        ? index.juzStarts[selectedJuz][1] === 1
          ? index.juzStarts[selectedJuz][0] - 1
          : index.juzStarts[selectedJuz][0]
        : 114;

    // Group levels by Surah section like HTML lv(j)
    const sections: Array<{ headSurah: number; ids: number[] }> = [];
    ids.forEach((id) => {
      const u = index.units[id];
      const s0 = u.s[0];
      const headSurah = u.k === 's' ? 0 : s0;
      const last = sections[sections.length - 1];
      if (!last || last.headSurah !== headSurah) {
        sections.push({ headSurah, ids: [id] });
      } else {
        last.ids.push(id);
      }
    });

    return (
      <div className="space-y-3">
        <div className="sticky top-[58px] z-20 flex items-center gap-1.5 rounded-[20px] border-2 border-white/75 bg-[var(--card)]/95 px-2.5 py-2 shadow-sm backdrop-blur-md sm:top-[66px] lg:top-[76px] dark:border-white/15">
          <button type="button" onClick={() => setSelectedJuz(null)} className="ac-sq !h-10 !w-10">
            ←
          </button>
          <button
            type="button"
            disabled={selectedJuz < 2}
            onClick={() => setSelectedJuz(selectedJuz - 1)}
            aria-label="Juz sebelumnya"
            className="ac-sq !h-10 !w-10"
          >
            ‹
          </button>
          <div className="min-w-0 flex-1 text-center">
            <b className="block truncate text-lg leading-tight font-extrabold sm:text-xl">
              Juz {selectedJuz}
            </b>
            <small className="block truncate text-xs font-bold opacity-80 tabular-nums sm:text-sm">
              {SURAHS[startSurah - 1]?.id} – {SURAHS[endSurah - 1]?.id} · {done}/{total} level
            </small>
          </div>
          <button
            type="button"
            disabled={selectedJuz > 29}
            onClick={() => setSelectedJuz(selectedJuz + 1)}
            aria-label="Juz berikutnya"
            className="ac-sq !h-10 !w-10"
          >
            ›
          </button>
        </div>

        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-4">
          <section className="ac-hero flex items-center justify-between gap-3 !p-3.5 lg:col-span-5 lg:p-5">
            <div>
              <h2 className="text-[28px] leading-tight font-extrabold text-white sm:text-[32px]">
                Juz {selectedJuz}
              </h2>
              <p className="text-xs font-bold opacity-95 sm:text-sm">
                {SURAHS[startSurah - 1]?.id} – {SURAHS[endSurah - 1]?.id}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/25 px-3 py-1 text-xs font-extrabold tabular-nums">
              <AppIcon name="star" size={14} /> {done}/{total} level
            </span>
          </section>

          <div className="lg:col-span-7">{renderModeAndLevelSelector()}</div>
        </div>

        <div className="space-y-2.5">
          {sections.map((sec, sIdx) => (
            <div key={`sec-${sec.headSurah}-${sIdx}`} className="space-y-2">
              {sec.headSurah > 0 && (
                <div className="ac-sh">
                  <b>
                    {sec.headSurah}. {SURAHS[sec.headSurah - 1]?.id}
                  </b>
                  <span className="font-uth text-[24px] leading-none sm:text-[26px]">
                    {SURAHS[sec.headSurah - 1]?.arShort}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3 lg:grid-cols-5 lg:gap-3.5 xl:grid-cols-6">
                {sec.ids.map((id, idIdx) => {
                  const globalIdx = ids.indexOf(id) + 1;
                  const u = index.units[id];
                  const hasTr = getTranslationWordsForUnit(u, index.translations).length > 0;
                  const effMode: FunPlayMode = mode === 't' && hasTr ? 't' : 'a';
                  const key = getProgressKey(id, effMode, level);
                  const st = player.lv[key] ?? 0;
                  const prog = player.prog[key];
                  const isInProgress = Boolean(prog && !prog.done && prog.p > 0);
                  const wrongCount = prog?.w?.filter((k) => k.startsWith('w:')).length ?? 0;
                  const firstSurah = SURAHS[u.s[0] - 1];
                  const totalW =
                    effMode === 't'
                      ? getTranslationWordsForUnit(u, index.translations).length
                      : u.W.length;

                  return (
                    <button
                      key={id}
                      type="button"
                      data-tour={sIdx === 0 && idIdx === 0 ? 'fun-first-card' : undefined}
                      onClick={() => onSelectUnit(id, 0)}
                      className={`ac-jz grid gap-0.5 hover:-translate-y-0.5 ${
                        st ? 'dn' : isInProgress ? 'ip' : ''
                      }`}
                    >
                      <small className="text-xs font-bold opacity-75">Level</small>
                      <b className="text-[30px] leading-none font-extrabold tabular-nums">
                        {globalIdx}
                      </b>
                      <span className="flex justify-center gap-0.5 py-0.5">
                        {Array.from({ length: 3 }, (_, i) => (
                          <AppIcon key={i} name={i < st ? 'star' : 'star0'} size={17} />
                        ))}
                      </span>
                      <small className="truncate text-xs font-bold opacity-85">
                        {u.k === 's' ? firstSurah?.id ?? '' : u.hl}
                      </small>
                      {level === 3 && (
                        <small className="inline-flex items-center justify-center gap-0.5 text-[11px] font-extrabold text-[#6d28d9] tabular-nums dark:text-[#ddd6fe]">
                          <AppIcon name="timer" size={12} />
                          <span>{formatClockSeconds(computeFunDurationSeconds(totalW, totalW, effMode))}</span>
                        </small>
                      )}
                      {wrongCount > 0 && (
                        <small className="text-xs font-extrabold text-[#dc2626] dark:text-[#fca5a5]">
                          {wrongCount} kata keliru
                        </small>
                      )}
                      {!st && isInProgress && prog && (
                        <div className="ac-bar mt-1 !h-2">
                          <i style={{ width: `${(prog.p / Math.max(1, totalW)) * 100}%` }} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- MAIN BROWSE SCREEN (PER JUZ / PER SURAT) ---
  const q = searchQuery.trim().toLowerCase();
  const filteredSurahs = SURAHS.filter(
    (s) =>
      !q ||
      s.id.toLowerCase().includes(q) ||
      s.arti.toLowerCase().includes(q) ||
      String(s.no) === q,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-4">
        <section className="ac-hero flex items-center gap-3 lg:col-span-5">
          <div className="shrink-0">
            <BotAvatar
              charIndex={player.char}
              colorIndex={player.bot}
              hatIndex={player.hat}
              uid={avatarUid}
              size={64}
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight font-extrabold text-white">Fun Qur’an</h2>
            <p className="text-sm font-bold opacity-95">
              Susun kata Arab &amp; arti ayat, raih 3 bintang di setiap halaman!
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="check" size={12} /> {player.pd}/{index.allIds.length} Selesai
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="star" size={12} /> {formatIdNumber(player.stars)} Bintang
              </span>
            </div>
          </div>
        </section>

        <div className="lg:col-span-7">{renderModeAndLevelSelector()}</div>
      </div>

      <div className="sticky top-[58px] z-20 space-y-2 rounded-[20px] bg-[var(--sky2)]/85 py-1 backdrop-blur-md sm:top-[66px] lg:top-[76px]">
        <div data-tour="fun-browse" className="ac-seg">
          <button
            type="button"
            onClick={() => setBrowseMode('j')}
            className={`ac-seg-btn ${browseMode === 'j' ? 'on' : ''}`}
          >
            <AppIcon name="books" size={17} />
            <span>Per Juz (1–30)</span>
          </button>
          <button
            type="button"
            onClick={() => setBrowseMode('s')}
            className={`ac-seg-btn ${browseMode === 's' ? 'on' : ''}`}
          >
            <AppIcon name="bookg" size={17} />
            <span>Per Surat (114)</span>
          </button>
        </div>

        {browseMode === 's' && (
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari surat (ejaan Indonesia / arti)…"
            aria-label="Cari surat"
            className="ac-srch"
          />
        )}
      </div>

      {browseMode === 'j' ? (
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 sm:gap-3.5 lg:grid-cols-6 lg:gap-4">
          {Array.from({ length: 30 }, (_, idx) => {
            const juz = idx + 1;
            const [done, total] = getJuzProgress(index, player.lv, juz, mode, level);
            const startSurah = SURAHS[index.juzStarts[idx][0] - 1];
            const isFull = done === total && total > 0;
            const isJuzAmma = juz === 30 && !isFull;
            const hasTopTag = isFull || isJuzAmma;
            return (
              <button
                key={juz}
                type="button"
                data-tour={idx === 0 ? 'fun-first-card' : undefined}
                onClick={() => setSelectedJuz(juz)}
                className={`ac-jz grid gap-0.5 hover:-translate-y-0.5 ${
                  hasTopTag ? '!pt-4' : ''
                } ${isFull ? 'dn' : done > 0 ? 'ip' : ''}`}
              >
                {isFull && <span className="ac-bs">Beres!</span>}
                {isJuzAmma && (
                  <span className="ac-bs !bg-[#4a9be0] !shadow-[0_2px_0_#2f78b8]">Juz ‘Amma</span>
                )}
                <small className="text-[16px] leading-tight font-extrabold opacity-90 sm:text-[17px]">
                  Juz
                </small>
                <b className="text-[34px] leading-none font-extrabold tabular-nums sm:text-[36px]">
                  {juz}
                </b>
                <small className="truncate text-xs font-bold opacity-85">
                  {startSurah?.id ?? ''}
                </small>
                <small className="text-xs font-bold opacity-80 tabular-nums">
                  {done}/{total} level
                </small>
                <div className="ac-bar mt-1 !h-2">
                  <i style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">

          <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3">
            {filteredSurahs.map((s, sIdx) => {
              const segs = index.surahSegments[s.no] ?? [];
              const done = segs.filter((id) => {
                const u = index.units[id];
                const hasTr = getTranslationWordsForUnit(u, index.translations).length > 0;
                const effMode: FunPlayMode = mode === 't' && hasTr ? 't' : 'a';
                return getModeStars(player.lv, id, effMode, level) > 0;
              }).length;
              const isDn = done === segs.length && segs.length > 0;
              const isIp = !isDn && done > 0;
              return (
                <button
                  key={s.no}
                  type="button"
                  data-tour={sIdx === 0 ? 'fun-first-card' : undefined}
                  onClick={() => {
                    if (segs.length > 1) {
                      setSelectedSurah(s.no);
                    } else if (segs.length === 1) {
                      onSelectUnit(segs[0], s.no);
                    }
                  }}
                  className="ac-card flex w-full cursor-pointer items-center gap-3 !rounded-[22px] !px-3.5 !py-2.5 text-left transition hover:-translate-y-0.5 active:translate-y-0.5"
                  style={{
                    background: isDn ? 'var(--dn)' : isIp ? 'var(--ip)' : 'var(--card)',
                  }}
                >
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] text-lg font-extrabold tabular-nums"
                    style={{
                      background: isDn ? '#43c463' : isIp ? '#ffd84d' : 'var(--soft)',
                      color: isDn ? '#fff' : 'var(--ink)',
                    }}
                  >
                    {s.no}
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[18px] leading-tight font-extrabold">
                      {s.id}
                    </b>
                    <small className="mb-1 block text-[13px] font-bold opacity-80 tabular-nums">
                      {s.arti} · {s.ayat} ayat · Juz {index.surahFirstJuz[s.no]}
                      {segs.length > 1 ? ` · ${segs.length} bagian` : ''}
                      {level === 3 && segs.length === 1 && (() => {
                        const u = index.units[segs[0]];
                        const hasTr = u ? getTranslationWordsForUnit(u, index.translations).length > 0 : false;
                        const effM: FunPlayMode = mode === 't' && hasTr ? 't' : 'a';
                        const wLen = u ? (effM === 't' ? getTranslationWordsForUnit(u, index.translations).length : u.W.length) : 0;
                        return wLen > 0
                          ? ` · ⏱ ${formatClockSeconds(computeFunDurationSeconds(wLen, wLen, effM))}`
                          : '';
                      })()}
                    </small>
                    <div className="ac-bar !h-2">
                      <i style={{ width: `${(done / Math.max(1, segs.length)) * 100}%` }} />
                    </div>
                  </div>
                  <span className="font-uth shrink-0 text-[24px] leading-none sm:text-[26px]">
                    {s.arShort}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
