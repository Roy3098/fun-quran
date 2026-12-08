import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Music, SlidersHorizontal } from 'lucide-react';
import { QARI_LIST, getAyahAudioUrl } from '../lib/audio';
import { SURAHS } from '../lib/mushaf';
import type { PageAyahRef } from '../types/quran';
import { AppIcon } from './AppIcon';

export type MurottalSourceMode = 'page' | 'custom';

interface MurottalPlayerProps {
  ayahRefs?: PageAyahRef[];
  qariCode: string;
  onChangeQari: (code: string) => void;
  selectedAyah?: { surah: number; ayah: number } | null;
  onActiveAyahChange?: (ayah: { surah: number; ayah: number } | null) => void;
  viewMode?: 'hafalan' | 'terjemah';
  onToggleViewMode?: () => void;
  defaultSourceMode?: MurottalSourceMode;
  showSummaryBar?: boolean;
  enableTourAttrs?: boolean;
}

const REPEAT_COUNTS = [1, 2, 3, 5, 10, 0] as const;
const SPEEDS = [0.75, 1, 1.25] as const;

export function MurottalPlayer({
  ayahRefs = [],
  qariCode,
  onChangeQari,
  selectedAyah,
  onActiveAyahChange,
  viewMode = 'hafalan',
  onToggleViewMode,
  defaultSourceMode,
  showSummaryBar = false,
  enableTourAttrs = true,
}: MurottalPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);

  const hasPageMode = ayahRefs.length > 0;
  const initialMode: MurottalSourceMode =
    defaultSourceMode === 'custom' || !hasPageMode ? 'custom' : 'page';

  const initialSurahNo = ayahRefs[0]?.surah ?? 1;
  const initialSurahMeta = SURAHS.find((s) => s.no === initialSurahNo) ?? SURAHS[0];

  const [sourceMode, setSourceMode] = useState<MurottalSourceMode>(initialMode);
  const [showSettings, setShowSettings] = useState(false);

  // Page-scoped ayah indices
  const [rangeStartIdx, setRangeStartIdx] = useState(0);
  const [rangeEndIdx, setRangeEndIdx] = useState(Math.max(0, ayahRefs.length - 1));

  // Custom Surah & Ayah range state
  const [customSurahNo, setCustomSurahNo] = useState<number>(initialSurahMeta.no);
  const [customFromAyah, setCustomFromAyah] = useState<number>(1);
  const [customToAyah, setCustomToAyah] = useState<number>(initialSurahMeta.ayat);
  const customTouchedRef = useRef(false);

  const [ayahRepeatMax, setAyahRepeatMax] = useState<number>(3);
  const [rangeRepeatMax, setRangeRepeatMax] = useState<number>(1);
  const [speed, setSpeed] = useState<number>(1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [ayahRepDone, setAyahRepDone] = useState(1);
  const [rangeRepDone, setRangeRepDone] = useState(1);

  const sourceModeRef = useRef(sourceMode);
  sourceModeRef.current = sourceMode;

  const customSurahMeta = useMemo(
    () => SURAHS.find((s) => s.no === customSurahNo) ?? SURAHS[0],
    [customSurahNo],
  );

  const safeCustomFrom = Math.max(1, Math.min(customFromAyah, customSurahMeta.ayat));
  const safeCustomTo = Math.max(safeCustomFrom, Math.min(customToAyah, customSurahMeta.ayat));

  const customAyahRefs = useMemo<PageAyahRef[]>(() => {
    const list: PageAyahRef[] = [];
    for (let a = safeCustomFrom; a <= safeCustomTo; a++) {
      list.push({
        surah: customSurahMeta.no,
        ayah: a,
        groupIndex: a - safeCustomFrom,
        label: `${customSurahMeta.id} ${a}`,
      });
    }
    return list;
  }, [customSurahMeta.id, customSurahMeta.no, safeCustomFrom, safeCustomTo]);

  // Reset page range when page ayahRefs changes (do not interrupt active custom playback)
  useEffect(() => {
    setRangeStartIdx(0);
    setRangeEndIdx(Math.max(0, ayahRefs.length - 1));

    if (!customTouchedRef.current && ayahRefs[0]?.surah) {
      const meta = SURAHS.find((s) => s.no === ayahRefs[0].surah) ?? SURAHS[0];
      setCustomSurahNo(meta.no);
      setCustomFromAyah(1);
      setCustomToAyah(meta.ayat);
    }

    if (ayahRefs.length === 0) {
      setSourceMode('custom');
    } else if (sourceModeRef.current === 'page') {
      setCurrentIdx(0);
      setAyahRepDone(1);
      setRangeRepDone(1);
      setIsPlaying(false);
      setAudioError(null);
      onActiveAyahChange?.(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayahRefs]);

  // Tapping an ayah on the Mushaf page jumps directly to that ayah in page mode
  useEffect(() => {
    if (!selectedAyah || ayahRefs.length === 0) return;
    const found = ayahRefs.findIndex(
      (a) => a.surah === selectedAyah.surah && a.ayah === selectedAyah.ayah,
    );
    if (found >= 0) {
      setSourceMode('page');
      setRangeStartIdx(found);
      setRangeEndIdx(found);
      setCurrentIdx(found);
      setAyahRepDone(1);
      setRangeRepDone(1);
      setAudioError(null);
    }
  }, [selectedAyah, ayahRefs]);

  // Auto-close settings popover when clicking/touching outside or pressing Escape
  useEffect(() => {
    if (!showSettings) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (target.closest('[role="dialog"]')) return;
      setShowSettings(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSettings(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSettings]);

  const effectiveRefs = sourceMode === 'custom' || !hasPageMode ? customAyahRefs : ayahRefs;
  const effectiveStart =
    sourceMode === 'custom' || !hasPageMode ? 0 : Math.min(rangeStartIdx, rangeEndIdx);
  const effectiveEnd =
    sourceMode === 'custom' || !hasPageMode
      ? Math.max(0, customAyahRefs.length - 1)
      : Math.max(rangeStartIdx, rangeEndIdx);

  const clampedIdx = Math.max(effectiveStart, Math.min(currentIdx, effectiveEnd));
  const activeRef = effectiveRefs[clampedIdx] ?? effectiveRefs[0] ?? null;

  const activeUrl = useMemo(() => {
    if (!activeRef) return '';
    return getAyahAudioUrl(activeRef.surah, activeRef.ayah, qariCode);
  }, [activeRef, qariCode]);

  const stateRef = useRef({
    effectiveStart,
    effectiveEnd,
    ayahRepeatMax,
    rangeRepeatMax,
    currentIdx: clampedIdx,
    ayahRepDone,
    rangeRepDone,
    isPlaying,
  });

  stateRef.current = {
    effectiveStart,
    effectiveEnd,
    ayahRepeatMax,
    rangeRepeatMax,
    currentIdx: clampedIdx,
    ayahRepDone,
    rangeRepDone,
    isPlaying,
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeUrl) return;

    if (audio.src !== activeUrl) {
      audio.src = activeUrl;
    }
    audio.playbackRate = speed;

    if (isPlaying) {
      setIsLoading(true);
      setAudioError(null);
      onActiveAyahChange?.(activeRef ? { surah: activeRef.surah, ayah: activeRef.ayah } : null);
      audio
        .play()
        .then(() => setIsLoading(false))
        .catch(() => {
          setIsLoading(false);
          setIsPlaying(false);
          setAudioError('Audio murottal gagal diputar. Ketuk Putar lagi atau ganti Qari.');
        });
    } else {
      audio.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUrl, isPlaying]);

  const handleEnded = () => {
    const st = stateRef.current;
    const audio = audioRef.current;
    if (!audio) return;

    if (st.ayahRepeatMax === 0 || st.ayahRepDone < st.ayahRepeatMax) {
      setAyahRepDone(st.ayahRepDone + 1);
      audio.currentTime = 0;
      void audio.play();
      return;
    }

    if (st.currentIdx < st.effectiveEnd) {
      setCurrentIdx(st.currentIdx + 1);
      setAyahRepDone(1);
      return;
    }

    if (st.rangeRepeatMax === 0 || st.rangeRepDone < st.rangeRepeatMax) {
      setRangeRepDone(st.rangeRepDone + 1);
      setCurrentIdx(st.effectiveStart);
      setAyahRepDone(1);
      if (st.effectiveStart === st.currentIdx) {
        audio.currentTime = 0;
        void audio.play();
      }
      return;
    }

    setIsPlaying(false);
    setAyahRepDone(1);
    setRangeRepDone(1);
    setCurrentIdx(st.effectiveStart);
    onActiveAyahChange?.(null);
  };

  const handlePlayPause = () => {
    if (effectiveRefs.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    const targetIdx = Math.max(effectiveStart, Math.min(currentIdx, effectiveEnd));
    setCurrentIdx(targetIdx);
    setAyahRepDone(1);
    setRangeRepDone(1);
    setIsPlaying(true);
  };

  const handleStop = () => {
    setIsPlaying(false);
    setAyahRepDone(1);
    setRangeRepDone(1);
    setCurrentIdx(effectiveStart);
    onActiveAyahChange?.(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  };

  const handleStep = (delta: -1 | 1) => {
    if (effectiveRefs.length === 0) return;

    if (sourceMode === 'custom' || !hasPageMode) {
      if (safeCustomFrom === safeCustomTo) {
        const nextAyah = Math.max(1, Math.min(customSurahMeta.ayat, safeCustomFrom + delta));
        customTouchedRef.current = true;
        setCustomFromAyah(nextAyah);
        setCustomToAyah(nextAyah);
        setCurrentIdx(0);
        setAyahRepDone(1);
        setRangeRepDone(1);
        return;
      }
      const next = Math.max(0, Math.min(customAyahRefs.length - 1, clampedIdx + delta));
      setCurrentIdx(next);
      setAyahRepDone(1);
      return;
    }

    const isSingleAyahSelected = effectiveStart === effectiveEnd;
    if (isSingleAyahSelected) {
      const next = Math.max(0, Math.min(ayahRefs.length - 1, effectiveStart + delta));
      setRangeStartIdx(next);
      setRangeEndIdx(next);
      setCurrentIdx(next);
      setAyahRepDone(1);
      setRangeRepDone(1);
      return;
    }
    const next = Math.max(effectiveStart, Math.min(effectiveEnd, clampedIdx + delta));
    setCurrentIdx(next);
    setAyahRepDone(1);
  };

  const handleSwitchSourceMode = (nextMode: MurottalSourceMode) => {
    if (nextMode === sourceMode) return;
    if (nextMode === 'page' && !hasPageMode) return;
    setIsPlaying(false);
    setAudioError(null);
    setAyahRepDone(1);
    setRangeRepDone(1);
    setCurrentIdx(0);
    onActiveAyahChange?.(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSourceMode(nextMode);
  };

  const handleSelectCustomSurah = (surahNo: number) => {
    const meta = SURAHS.find((s) => s.no === surahNo) ?? SURAHS[0];
    customTouchedRef.current = true;
    setCustomSurahNo(meta.no);
    setCustomFromAyah(1);
    setCustomToAyah(meta.ayat);
    setCurrentIdx(0);
    setAyahRepDone(1);
    setRangeRepDone(1);
    setAudioError(null);
  };

  const activeSurahLabel = useMemo(() => {
    const targetSurahNo = activeRef?.surah ?? customSurahMeta.no;
    return SURAHS.find((s) => s.no === targetSurahNo)?.id ?? customSurahMeta.id;
  }, [activeRef, customSurahMeta]);

  const customRangeSummary =
    safeCustomFrom === safeCustomTo
      ? `QS ${customSurahMeta.id} : ${safeCustomFrom}`
      : `QS ${customSurahMeta.id} · Ayat ${safeCustomFrom}–${safeCustomTo}`;

  const playButtonLabel = isLoading
    ? 'Memuat'
    : isPlaying && activeRef
      ? sourceMode === 'custom' || !hasPageMode
        ? `${activeRef.surah}:${activeRef.ayah} (${ayahRepDone}/${ayahRepeatMax === 0 ? '∞' : ayahRepeatMax})`
        : `${activeRef.ayah} (${ayahRepDone}/${ayahRepeatMax === 0 ? '∞' : ayahRepeatMax})`
      : 'Murottal';

  if (effectiveRefs.length === 0) return null;

  return (
    <section
      ref={containerRef}
      aria-label="Pemutar Murottal dan Alih Tampilan"
      className="ac-card relative flex-none !rounded-[20px] !p-2"
    >
      <audio
        ref={audioRef}
        preload="none"
        onEnded={handleEnded}
        onError={() => {
          setIsLoading(false);
          setIsPlaying(false);
          setAudioError('Sumber audio murottal sementara tidak merespons.');
        }}
      />

      {/* Unified top row: Murottal play controls + Icon-only Murottal Settings + Icon-only Terjemah/Mushaf Toggle */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            aria-label="Ayat sebelumnya"
            title="Ayat sebelumnya"
            className="ac-sq !h-10 !w-9 shrink-0 !rounded-xl"
          >
            <AppIcon name="prev" size={15} />
          </button>
          <button
            type="button"
            data-tour={enableTourAttrs ? 'hifdz-murottal-play' : undefined}
            onClick={handlePlayPause}
            className="ac-btn ac-btn--blue !min-h-10 shrink-0 !rounded-[14px] !px-3 !py-1 !text-sm whitespace-nowrap tabular-nums"
          >
            <AppIcon name={isLoading ? 'timer' : isPlaying ? 'pause' : 'play'} size={16} />
            <span>{playButtonLabel}</span>
          </button>
          <button
            type="button"
            onClick={handleStop}
            aria-label="Hentikan murottal"
            title="Hentikan murottal"
            className="ac-sq !h-10 !w-9 shrink-0 !rounded-xl"
          >
            <AppIcon name="stop" size={15} />
          </button>
          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Ayat berikutnya"
            title="Ayat berikutnya"
            className="ac-sq !h-10 !w-9 shrink-0 !rounded-xl"
          >
            <AppIcon name="next" size={15} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-tour={enableTourAttrs ? 'hifdz-murottal-settings' : undefined}
            onClick={() => setShowSettings((v) => !v)}
            aria-expanded={showSettings}
            aria-label="Atur Murottal (Qari, Surat, Rentang Ayat & Pengulangan)"
            title="Atur Murottal"
            className={`ac-sq !h-10 !w-11 shrink-0 !gap-0.5 !rounded-xl transition ${
              showSettings
                ? '!border-[#63b2f2] !bg-[#e0f2fe] !text-[#0369a1] dark:!border-[#38bdf8] dark:!bg-[#0c4a6e]/60 dark:!text-[#bae6fd]'
                : ''
            }`}
          >
            <SlidersHorizontal size={17} strokeWidth={2.5} aria-hidden="true" />
            <Music size={12} strokeWidth={2.5} aria-hidden="true" />
          </button>

          {onToggleViewMode && (
            <button
              type="button"
              data-tour={enableTourAttrs ? 'hifdz-murottal-terjemah' : undefined}
              onClick={onToggleViewMode}
              aria-label={
                viewMode === 'hafalan'
                  ? 'Lihat Terjemah & Tafsir halaman ini'
                  : 'Kembali ke Mushaf Hafalan'
              }
              title={viewMode === 'hafalan' ? 'Terjemah & Tafsir' : 'Kembali ke Mushaf'}
              aria-pressed={viewMode === 'terjemah'}
              className={`ac-sq !h-10 !w-10 shrink-0 !rounded-xl transition ${
                viewMode === 'terjemah'
                  ? '!border-[#92d034] !bg-[#7cb518] !text-white'
                  : ''
              }`}
            >
              <AppIcon name={viewMode === 'hafalan' ? 'tafsir' : 'book'} size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Compact info line when playing custom Surah/Ayah or rendered standalone */}
      {(sourceMode === 'custom' || showSummaryBar) && (
        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-black/8 pt-1.5 text-xs font-bold dark:border-white/10">
          <div className="flex min-w-0 items-center gap-1.5 text-[var(--ink)]">
            <BookOpen size={14} className="shrink-0 text-[#4a9be0]" aria-hidden="true" />
            <span className="truncate tabular-nums">
              {sourceMode === 'custom' || !hasPageMode
                ? isPlaying && activeRef
                  ? `Custom: ${activeSurahLabel} · Ayat ${activeRef.ayah} (${safeCustomFrom}–${safeCustomTo})`
                  : `Custom: ${customRangeSummary}`
                : `Halaman ini · ${activeSurahLabel}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-[var(--soft)] px-2.5 py-1 text-xs font-extrabold text-[#2563eb] transition hover:brightness-95 dark:text-[#7dd3fc]"
          >
            Pilih Surat/Ayat
          </button>
        </div>
      )}

      {/* Floating Qari, Custom Surah & Range Repeat Settings Popover */}
      {showSettings && (
        <div
          data-tour={enableTourAttrs ? 'hifdz-murottal-repeat' : undefined}
          className="absolute right-0 top-[calc(100%+6px)] z-30 max-h-[75dvh] w-[min(420px,calc(100vw-1.5rem))] space-y-2.5 overflow-y-auto rounded-[22px] border-2 border-white/85 bg-[var(--card)] p-3 shadow-2xl dark:border-white/15"
        >
          <div className="flex items-center justify-between gap-2 border-b border-black/8 pb-1.5 dark:border-white/10">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
              <SlidersHorizontal size={15} />
              <span>Pengaturan Murottal</span>
            </span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              aria-label="Tutup pengaturan murottal"
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-[var(--soft)] text-sm font-extrabold"
            >
              ✕
            </button>
          </div>

          {hasPageMode && (
            <div className="space-y-1">
              <span className="block text-xs font-extrabold opacity-80">Sumber Bacaan</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--soft)] p-1">
                <button
                  type="button"
                  onClick={() => handleSwitchSourceMode('page')}
                  className={`min-h-[38px] cursor-pointer rounded-lg px-2 py-1 text-xs font-extrabold whitespace-nowrap transition sm:text-sm ${
                    sourceMode === 'page'
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  Halaman Ini
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSourceMode('custom')}
                  className={`min-h-[38px] cursor-pointer rounded-lg px-2 py-1 text-xs font-extrabold whitespace-nowrap transition sm:text-sm ${
                    sourceMode === 'custom'
                      ? 'bg-[#4a9be0] text-white shadow-[0_2px_0_#2f78b8]'
                      : 'text-[var(--ink)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  Custom Surat &amp; Ayat
                </button>
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
            <span className="opacity-80">Qari</span>
            <select
              value={qariCode}
              onChange={(e) => onChangeQari(e.target.value)}
              className="h-10 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--ink)] sm:text-sm"
            >
              {QARI_LIST.map((q) => (
                <option key={q.code} value={q.code}>
                  {q.name}
                </option>
              ))}
            </select>
          </label>

          {sourceMode === 'page' && hasPageMode ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
                <span className="opacity-80">Dari Ayat</span>
                <select
                  value={effectiveStart}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setRangeStartIdx(val);
                    if (val > rangeEndIdx) setRangeEndIdx(val);
                    setCurrentIdx(val);
                    setAyahRepDone(1);
                    setRangeRepDone(1);
                  }}
                  className="h-10 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2 text-xs font-bold tabular-nums text-[var(--ink)] sm:text-sm"
                >
                  {ayahRefs.map((ref, idx) => (
                    <option key={`s-${ref.surah}-${ref.ayah}-${idx}`} value={idx}>
                      Ayat {ref.ayah}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
                <span className="opacity-80">Sampai Ayat</span>
                <select
                  value={effectiveEnd}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setRangeEndIdx(val);
                    if (val < rangeStartIdx) setRangeStartIdx(val);
                    setCurrentIdx(Math.min(currentIdx, val));
                    setAyahRepDone(1);
                    setRangeRepDone(1);
                  }}
                  className="h-10 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2 text-xs font-bold tabular-nums text-[var(--ink)] sm:text-sm"
                >
                  {ayahRefs.map((ref, idx) => (
                    <option key={`e-${ref.surah}-${ref.ayah}-${idx}`} value={idx}>
                      Ayat {ref.ayah}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl bg-[var(--soft)]/60 p-2.5">
              <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
                <span className="opacity-80">Pilih Surat</span>
                <select
                  value={customSurahMeta.no}
                  onChange={(e) => handleSelectCustomSurah(Number(e.target.value))}
                  className="h-10 rounded-xl border-2 border-[#4a9be0] bg-[var(--card)] px-2.5 text-xs font-bold tabular-nums text-[var(--ink)] sm:text-sm"
                >
                  {SURAHS.map((s) => (
                    <option key={`cs-${s.no}`} value={s.no}>
                      {s.no}. {s.id} ({s.ayat} ayat)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
                  <span className="opacity-80">Dari Ayat</span>
                  <select
                    value={safeCustomFrom}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      customTouchedRef.current = true;
                      setCustomFromAyah(val);
                      if (val > safeCustomTo) {
                        setCustomToAyah(val);
                      }
                      setCurrentIdx(0);
                      setAyahRepDone(1);
                      setRangeRepDone(1);
                    }}
                    className="h-10 rounded-xl border-2 border-[#4a9be0] bg-[var(--card)] px-2 text-xs font-bold tabular-nums text-[var(--ink)] sm:text-sm"
                  >
                    {Array.from({ length: customSurahMeta.ayat }, (_, idx) => {
                      const ay = idx + 1;
                      return (
                        <option key={`cf-${ay}`} value={ay}>
                          Ayat {ay}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-extrabold sm:text-sm">
                  <div className="flex items-center justify-between gap-1">
                    <span className="opacity-80">Sampai Ayat</span>
                    {(safeCustomFrom > 1 || safeCustomTo < customSurahMeta.ayat) && (
                      <button
                        type="button"
                        onClick={() => {
                          customTouchedRef.current = true;
                          setCustomFromAyah(1);
                          setCustomToAyah(customSurahMeta.ayat);
                          setCurrentIdx(0);
                          setAyahRepDone(1);
                          setRangeRepDone(1);
                        }}
                        className="cursor-pointer text-[11px] font-extrabold text-[#2563eb] underline dark:text-[#7dd3fc]"
                      >
                        Semua
                      </button>
                    )}
                  </div>
                  <select
                    value={safeCustomTo}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      customTouchedRef.current = true;
                      setCustomToAyah(val);
                      if (val < safeCustomFrom) {
                        setCustomFromAyah(val);
                      }
                      setCurrentIdx((prev) => Math.min(prev, Math.max(0, val - safeCustomFrom)));
                      setAyahRepDone(1);
                      setRangeRepDone(1);
                    }}
                    className="h-10 rounded-xl border-2 border-[#4a9be0] bg-[var(--card)] px-2 text-xs font-bold tabular-nums text-[var(--ink)] sm:text-sm"
                  >
                    {Array.from({ length: customSurahMeta.ayat }, (_, idx) => {
                      const ay = idx + 1;
                      return (
                        <option key={`ct-${ay}`} value={ay}>
                          Ayat {ay}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="space-y-1">
              <span className="block text-xs font-extrabold opacity-80">Ulang per ayat</span>
              <div className="grid grid-cols-6 gap-1.5">
                {REPEAT_COUNTS.map((cnt) => (
                  <button
                    key={`ar-${cnt}`}
                    type="button"
                    onClick={() => {
                      setAyahRepeatMax(cnt);
                      setAyahRepDone(1);
                    }}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-1 py-1.5 text-xs font-extrabold tabular-nums transition sm:text-sm ${
                      ayahRepeatMax === cnt
                        ? 'bg-[#4a9be0] text-white shadow-[0_2px_0_#2f78b8]'
                        : 'bg-[var(--soft)] text-[var(--ink)]'
                    }`}
                  >
                    {cnt === 0 ? '∞' : `${cnt}x`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-extrabold opacity-80">Ulang rentang</span>
              <div className="grid grid-cols-6 gap-1.5">
                {REPEAT_COUNTS.map((cnt) => (
                  <button
                    key={`rr-${cnt}`}
                    type="button"
                    onClick={() => {
                      setRangeRepeatMax(cnt);
                      setRangeRepDone(1);
                    }}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-1 py-1.5 text-xs font-extrabold tabular-nums transition sm:text-sm ${
                      rangeRepeatMax === cnt
                        ? 'bg-[var(--g)] text-white shadow-[0_2px_0_var(--gd)]'
                        : 'bg-[var(--soft)] text-[var(--ink)]'
                    }`}
                  >
                    {cnt === 0 ? '∞' : `${cnt}x`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-extrabold opacity-80">Tempo</span>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEEDS.map((sp) => (
                  <button
                    key={`sp-${sp}`}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-2 py-1.5 text-xs font-extrabold tabular-nums transition sm:text-sm ${
                      speed === sp
                        ? 'bg-[#4a9be0] text-white shadow-[0_2px_0_#2f78b8]'
                        : 'bg-[var(--soft)] text-[var(--ink)]'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {audioError && (
        <p className="mt-2 rounded-xl bg-[#fee2e2] px-3 py-1.5 text-xs font-bold text-[#b91c1c] sm:text-sm">
          {audioError}
        </p>
      )}
    </section>
  );
}
