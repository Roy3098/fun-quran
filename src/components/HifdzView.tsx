import { useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { playBeep, playSuccessFanfare } from '../lib/audio';
import {
  SURAHS,
  analyzeUnitWords,
  getLocalArabicForPageAyahs,
  getNeighborUnit,
  type MushafIndex,
} from '../lib/mushaf';
import { BOT_COLORS, getDueReviewIds, todayStr } from '../lib/progress';
import type { PlayerState, TafsirEditionId } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';
import { MurottalPlayer } from './MurottalPlayer';
import { MushafView } from './MushafView';
import { TafsirView } from './TafsirView';

interface HifdzViewProps {
  index: MushafIndex;
  player: PlayerState;
  avatarUid?: string | null;
  activeUnitId: number | null;
  onSelectUnit: (unitId: number | null) => void;
  selectedJuz?: number | null;
  onSelectJuz?: (juz: number | null) => void;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onBadgeToast: (text: string) => void;
  onOpenGuide?: () => void;
}

type HifdzMode = 0 | 1 | 2;
type HifdzViewTab = 'hafalan' | 'terjemah';

interface TrayTile {
  uid: string;
  wordIndex: number;
  text: string;
  surah: number;
  ayah: number;
}

interface DragState {
  tile: TrayTile;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const TRAY_BATCH_SIZE = 6;

export function HifdzView({
  index,
  player,
  avatarUid,
  activeUnitId,
  onSelectUnit,
  selectedJuz: controlledSelectedJuz,
  onSelectJuz,
  onUpdateProgress,
  onBadgeToast,
  onOpenGuide,
}: HifdzViewProps) {
  const [viewMode, setViewMode] = useState<HifdzViewTab>('hafalan');
  const [localSelectedJuz, setLocalSelectedJuz] = useState<number | null>(null);
  const selectedJuz =
    controlledSelectedJuz !== undefined ? controlledSelectedJuz : localSelectedJuz;
  const setSelectedJuz = (juz: number | null) => {
    setLocalSelectedJuz(juz);
    onSelectJuz?.(juz);
  };
  const [mode, setMode] = useState<HifdzMode>(0);
  const [readCount, setReadCount] = useState(0);

  const [hiddenSet, setHiddenSet] = useState<Set<number>>(new Set());
  const [orderedTargets, setOrderedTargets] = useState<number[]>([]);
  const [trayBatch, setTrayBatch] = useState<TrayTile[]>([]);
  const [testCorrect, setTestCorrect] = useState(0);
  const [testWrong, setTestWrong] = useState(0);
  const [badTileUid, setBadTileUid] = useState<string | null>(null);
  const [hintTileUid, setHintTileUid] = useState<string | null>(null);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dragOverWordIdx, setDragOverWordIdx] = useState<number | null>(null);
  const mushafScrollRef = useRef<HTMLDivElement | null>(null);

  const [highlightedGroup, setHighlightedGroup] = useState<number | null>(null);
  const [murottalActiveAyah, setMurottalActiveAyah] = useState<{ surah: number; ayah: number } | null>(
    null,
  );
  const [murottalSelectedAyah, setMurottalSelectedAyah] = useState<{
    surah: number;
    ayah: number;
  } | null>(null);
  const [doneModal, setDoneModal] = useState<{ firstTime: boolean; gain: number } | null>(null);
  const [pageTurnDir, setPageTurnDir] = useState<'next' | 'prev'>('next');
  const [wrongWordKeys, setWrongWordKeys] = useState<string[]>([]);
  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const unit = activeUnitId ? index.units[activeUnitId] : null;
  const dueIds = getDueReviewIds(player);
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

  const { wordLocations, ayahRefs } = useMemo(
    () => (unit ? analyzeUnitWords(unit) : { wordLocations: [], ayahRefs: [] }),
    [unit],
  );

  const localArabicByAyah = useMemo(
    () => (unit ? getLocalArabicForPageAyahs(index, unit.id, ayahRefs) : {}),
    [index, unit, ayahRefs],
  );


  const buildTrayBatch = (targets: number[], currentHidden: Set<number>) => {
    const remaining = targets.filter((wIdx) => currentHidden.has(wIdx));
    const batch: TrayTile[] = remaining.slice(0, TRAY_BATCH_SIZE).map((wIdx) => {
      const loc = wordLocations[wIdx];
      return {
        uid: `${wIdx}-${loc.text}`,
        wordIndex: wIdx,
        text: loc.text,
        surah: loc.surah,
        ayah: loc.ayah,
      };
    });
    return shuffleArray(batch);
  };

  const initHifdzMode = (nextMode: HifdzMode) => {
    setMode(nextMode);
    setTestCorrect(0);
    setTestWrong(0);
    setBadTileUid(null);
    setHintTileUid(null);
    setDragState(null);
    setDragOverWordIdx(null);

    if (!unit || nextMode === 0) {
      setHiddenSet(new Set());
      setOrderedTargets([]);
      setTrayBatch([]);
      return;
    }

    const hidden = new Set<number>();
    if (nextMode === 2) {
      wordLocations.forEach((loc) => hidden.add(loc.wordIndex));
    } else {
      const byGroup = new Map<number, number[]>();
      wordLocations.forEach((loc) => {
        const list = byGroup.get(loc.ayahGroup) ?? [];
        list.push(loc.wordIndex);
        byGroup.set(loc.ayahGroup, list);
      });
      byGroup.forEach((indices) => {
        let countPicked = 0;
        indices.forEach((idx, posInAyah) => {
          if (
            Math.random() < 0.48 ||
            (indices.length >= 2 && countPicked === 0 && posInAyah === indices.length - 1)
          ) {
            hidden.add(idx);
            countPicked++;
          }
        });
      });
    }

    const targets = [...hidden].sort((a, b) => a - b);
    setHiddenSet(hidden);
    setOrderedTargets(targets);
    setTrayBatch(buildTrayBatch(targets, hidden));
  };

  useEffect(() => {
    if (!unit) return;
    setReadCount(0);
    setHighlightedGroup(null);
    setMurottalActiveAyah(null);
    setMurottalSelectedAyah(null);
    setDoneModal(null);
    setViewMode('hafalan');
    setWrongWordKeys(player.hf[unit.id]?.w ?? []);
    initHifdzMode(0);
    onUpdateProgress((prev) => ({ ...prev, hcp: unit.id }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnitId]);

  const activeTargetWordIndex = useMemo(() => {
    if (mode === 0) return null;
    const next = orderedTargets.find((wIdx) => hiddenSet.has(wIdx));
    return next !== undefined ? next : null;
  }, [mode, orderedTargets, hiddenSet]);

  const activeTargetLoc =
    activeTargetWordIndex !== null ? wordLocations[activeTargetWordIndex] : null;

  useEffect(() => {
    if (!unit || mode === 0 || activeTargetWordIndex === null) return;
    const activeEl = mushafScrollRef.current?.querySelector(
      `[data-word-index="${activeTargetWordIndex}"]`,
    );
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [unit, mode, activeTargetWordIndex]);

  const clearHifdzWrongMarks = () => {
    if (!unit) return;
    setWrongWordKeys([]);
    onUpdateProgress((prev) => {
      const existing = prev.hf[unit.id];
      if (!existing) return prev;
      return {
        ...prev,
        hf: {
          ...prev.hf,
          [unit.id]: {
            s: existing.s,
            r: existing.r,
            d: existing.d,
          },
        },
      };
    });
  };

  const attemptPlaceTile = (tile: TrayTile, targetWordIdx: number) => {
    const loc = wordLocations[targetWordIdx];
    const expectedText = loc?.text;
    if (!expectedText) return;

    if (tile.wordIndex === targetWordIdx || tile.text === expectedText) {
      playBeep(Boolean(player.snd), 680, 0.12, 'sine');

      const nextHidden = new Set(hiddenSet);
      nextHidden.delete(targetWordIdx);
      setHiddenSet(nextHidden);
      setTrayBatch(buildTrayBatch(orderedTargets, nextHidden));

      setHintTileUid(null);
      setBadTileUid(null);
      setTestCorrect((c) => c + 1);

      if (nextHidden.size === 0) {
        playSuccessFanfare(Boolean(player.snd));
        if (testWrong === 0 && unit) {
          clearHifdzWrongMarks();
        }
        onBadgeToast('MasyaAllah! Semua ayat yang hilang berhasil disusun!');
      }
    } else {
      playBeep(Boolean(player.snd), 180, 0.24, 'square');
      setTestWrong((w) => w + 1);
      setBadTileUid(tile.uid);
      window.setTimeout(() => setBadTileUid(null), 350);

      if (unit) {
        const wordKey = `w:${targetWordIdx}`;
        if (!wrongWordKeys.includes(wordKey)) {
          const nextWrong = [...wrongWordKeys, wordKey];
          setWrongWordKeys(nextWrong);
          onUpdateProgress((prev) => {
            const existing = prev.hf[unit.id];
            return {
              ...prev,
              hf: {
                ...prev.hf,
                [unit.id]: {
                  s: existing?.s ?? 1,
                  r: existing?.r ?? 0,
                  d: existing?.d ?? todayStr(),
                  w: nextWrong,
                },
              },
            };
          });
        }
      }
    }
  };

  // Helper to locate a hidden word slot at or near pointer coordinates (20px forgiving radius)
  const findDropSlotAtPoint = (clientX: number, clientY: number): {
    slotIdx: number | null;
    inMushafBoard: boolean;
  } => {
    const container = mushafScrollRef.current;
    if (!container) return { slotIdx: null, inMushafBoard: false };
    const cRect = container.getBoundingClientRect();
    const inMushafBoard =
      clientX >= cRect.left &&
      clientX <= cRect.right &&
      clientY >= cRect.top &&
      clientY <= cRect.bottom;

    if (!inMushafBoard) return { slotIdx: null, inMushafBoard: false };

    // First check exact hit
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const slotAttr = (el as HTMLElement).dataset?.wordIndex;
      if (slotAttr !== undefined) {
        const idx = Number(slotAttr);
        if (hiddenSet.has(idx)) return { slotIdx: idx, inMushafBoard: true };
      }
    }

    // Nearest slot within forgiving 24px distance
    let bestIdx: number | null = null;
    let bestDist = 24;
    const slotBtns = container.querySelectorAll<HTMLElement>('[data-word-index]');
    slotBtns.forEach((btn) => {
      const idx = Number(btn.dataset.wordIndex);
      if (!hiddenSet.has(idx)) return;
      const r = btn.getBoundingClientRect();
      const dx = Math.max(r.left - clientX, 0, clientX - r.right);
      const dy = Math.max(r.top - clientY, 0, clientY - r.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });

    return { slotIdx: bestIdx, inMushafBoard: true };
  };

  // Latest state refs for window drag listeners
  const latestRef = useRef({
    dragState,
    activeTargetWordIndex,
    hiddenSet,
    wordLocations,
    attemptPlaceTile,
  });
  latestRef.current = {
    dragState,
    activeTargetWordIndex,
    hiddenSet,
    wordLocations,
    attemptPlaceTile,
  };

  useEffect(() => {
    if (!dragState) return;

    const onPointerMove = (e: PointerEvent) => {
      const cur = latestRef.current.dragState;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const isActive = cur.active || dist >= 8;

      setDragState({
        ...cur,
        x: e.clientX,
        y: e.clientY,
        active: isActive,
      });

      if (isActive) {
        const { slotIdx } = findDropSlotAtPoint(e.clientX, e.clientY);
        setDragOverWordIdx(slotIdx);

        // Gentle edge auto-scroll when dragging near top/bottom of Mushaf scroll box
        const box = mushafScrollRef.current;
        if (box) {
          const r = box.getBoundingClientRect();
          if (e.clientY >= r.top && e.clientY <= r.top + 36) {
            box.scrollTop -= 8;
          } else if (e.clientY <= r.bottom && e.clientY >= r.bottom - 36) {
            box.scrollTop += 8;
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const cur = latestRef.current.dragState;
      if (!cur) return;

      if (!cur.active) {
        // Simple tap: place into next active slot
        const target = latestRef.current.activeTargetWordIndex;
        if (target !== null) {
          latestRef.current.attemptPlaceTile(cur.tile, target);
        }
      } else {
        // Drag & drop release
        const { slotIdx, inMushafBoard } = findDropSlotAtPoint(e.clientX, e.clientY);
        if (slotIdx !== null) {
          latestRef.current.attemptPlaceTile(cur.tile, slotIdx);
        } else if (inMushafBoard && latestRef.current.activeTargetWordIndex !== null) {
          latestRef.current.attemptPlaceTile(cur.tile, latestRef.current.activeTargetWordIndex);
        }
      }

      setDragState(null);
      setDragOverWordIdx(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(dragState)]);

  const handleHintTile = () => {
    if (activeTargetWordIndex === null) return;
    const expectedText = wordLocations[activeTargetWordIndex]?.text;
    const match = trayBatch.find(
      (t) => t.wordIndex === activeTargetWordIndex || t.text === expectedText,
    );
    if (match) {
      setHintTileUid(match.uid);
    }
  };

  const handleMarkMemorized = () => {
    if (!unit) return;
    const prevRec = player.hf[unit.id];
    const firstTime = !prevRec || prevRec.s < 2;
    const gain = firstTime ? 10 : 2;
    playSuccessFanfare(Boolean(player.snd));

    onUpdateProgress((prev) => ({
      ...prev,
      coins: prev.coins + gain,
      hf: {
        ...prev.hf,
        [unit.id]: {
          s: 2,
          r: (prevRec?.r ?? 0) + 1,
          d: todayStr(),
          ...(wrongWordKeys.length > 0 && (mode === 0 || testWrong > 0) ? { w: wrongWordKeys } : {}),
        },
      },
    }));

    setDoneModal({ firstTime, gain });
  };

  const handleMarkNotYet = () => {
    if (!unit) return;
    onUpdateProgress((prev) => ({
      ...prev,
      hf: {
        ...prev.hf,
        [unit.id]: {
          s: 1,
          r: prev.hf[unit.id]?.r ?? 0,
          d: todayStr(),
          ...(wrongWordKeys.length > 0 ? { w: wrongWordKeys } : {}),
        },
      },
    }));
    onBadgeToast('Tidak apa-apa, ayo ulangi lagi');
    initHifdzMode(0);
  };

  const navigateUnit = (targetId: number, dir: 'next' | 'prev') => {
    if (!targetId) return;
    setPageTurnDir(dir);
    onSelectUnit(targetId);
  };

  // --- ACTIVE HIFDZ WORKSPACE ---
  if (unit) {
    const firstSurah = SURAHS[unit.s[0] - 1];
    const prevId = getNeighborUnit(index, unit.id, -1, 0);
    const nextId = getNeighborUnit(index, unit.id, 1, 0);
    const allAssembled = mode !== 0 && hiddenSet.size === 0;
    const accuracy =
      testCorrect + testWrong > 0 ? Math.round((testCorrect / (testCorrect + testWrong)) * 100) : 100;

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        {/* Top Bar (Mushaf RTL page navigation: ‹ next on left, › prev on right) */}
        <div className="flex flex-none items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            data-tour="hifdz-play-exit"
            onClick={() => onSelectUnit(null)}
            aria-label="Keluar"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10"
          >
            ✕
          </button>
          <button
            type="button"
            disabled={!nextId}
            onClick={() => nextId && navigateUnit(nextId, 'next')}
            aria-label="Halaman berikutnya"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10"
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
              Juz {unit.j} · {unit.hl}
            </small>
          </div>
          <button
            type="button"
            disabled={!prevId}
            onClick={() => prevId && navigateUnit(prevId, 'prev')}
            aria-label="Halaman sebelumnya"
            className="ac-sq !h-9 !w-9 !text-base sm:!h-10 sm:!w-10"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => onUpdateProgress((p) => ({ ...p, snd: p.snd ? 0 : 1 }))}
            aria-label="Suara"
            className="ac-sq !h-9 !w-9 sm:!h-10 sm:!w-10"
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

        {/* Workspace Grid on Desktop (Mushaf/Tafsir left, Murottal + Tray right), exact vertical stack on Mobile */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-4 lg:overflow-hidden">
          {/* Right Column on Desktop: Murottal + Bottom Tray (mobile uses order-1 and order-4) */}
          <div className="contents lg:order-2 lg:col-span-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:gap-3 lg:overflow-y-auto lg:pr-0.5">
            {/* Unified Murottal + Small Top-Right Mushaf/Terjemah Toggle */}
            <div data-tour="hifdz-murottal" className="order-1 flex-none lg:order-none">
              <MurottalPlayer
                ayahRefs={ayahRefs}
                qariCode={player.qari}
                onChangeQari={(code) => onUpdateProgress((prev) => ({ ...prev, qari: code }))}
                selectedAyah={murottalSelectedAyah}
                onActiveAyahChange={setMurottalActiveAyah}
                viewMode={viewMode}
                onToggleViewMode={() =>
                  setViewMode((v) => (v === 'hafalan' ? 'terjemah' : 'hafalan'))
                }
              />
            </div>

            {viewMode === 'hafalan' && (
              mode === 0 ? (
                <section className="ac-tray order-4 flex-none space-y-2 !p-3 lg:order-none">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold sm:text-sm">
                      Baca pelan-pelan, ulangi 10 kali. Ketuk ayat untuk murottal.
                    </span>
                    {player.hf[unit.id]?.s === 2 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-xs font-extrabold text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]">
                        <AppIcon name="check" size={12} />
                        <span>Sudah Hafal</span>
                      </span>
                    )}
                  </div>

                  {wrongWordIndexSet.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] px-2.5 py-1.5 text-xs font-extrabold text-[#991b1b] dark:border-[#991b1b]/60 dark:bg-[#7f1d1d]/25 dark:text-[#fecaca]">
                      <span>{wrongWordIndexSet.size} kata bertanda merah pernah keliru</span>
                      <button
                        type="button"
                        onClick={clearHifdzWrongMarks}
                        className="cursor-pointer rounded-md bg-white/80 px-2 py-0.5 text-xs font-extrabold underline dark:bg-black/25"
                      >
                        Hapus Tanda
                      </button>
                    </div>
                  )}

                  <div data-tour="hifdz-tray-actions" className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = readCount + 1;
                        setReadCount(next);
                        playBeep(Boolean(player.snd), 520, 0.12);
                        if (next === 10) {
                          onBadgeToast('Hebat! Sekarang coba mode Sebagian!');
                        }
                      }}
                      className="ac-btn w-full !min-h-11 !text-sm sm:!text-base"
                    >
                      <AppIcon name="repeat" size={17} />
                      <span>Sudah baca ({Math.min(readCount, 10)}/10)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkMemorized}
                      className="ac-btn ac-btn--blue w-full !min-h-11 !text-sm sm:!text-base"
                    >
                      <AppIcon name="check" size={17} />
                      <span>Aku hafal!</span>
                    </button>
                  </div>
                </section>
              ) : (
                /* Sebagian & Semua: Standby tray matching Fun Quran .ac-opt tiles + Drag & Drop or Tap */
                <section className="ac-tray order-4 flex-none space-y-2 !p-3 lg:order-none">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-extrabold">
                    <div className="min-w-0">
                      <p className="truncate text-xs sm:text-sm">
                        {allAssembled
                          ? 'Semua ayat berhasil disusun!'
                          : activeTargetLoc
                            ? `Seret / ketuk ke ${SURAHS[activeTargetLoc.surah - 1]?.id} ayat ${activeTargetLoc.ayah} (${hiddenSet.size} sisa)`
                            : 'Seret atau ketuk kata'}
                      </p>
                      <p className="text-xs font-bold opacity-80 tabular-nums sm:text-[13px]">
                        Akurasi: {accuracy}% ({testCorrect} benar · {testWrong} keliru)
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!allAssembled && (
                        <button
                          type="button"
                          onClick={handleHintTile}
                          className="ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs"
                        >
                          <AppIcon name="bulb" size={14} />
                          <span>Petunjuk</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {!allAssembled ? (
                    <div
                      className="flex flex-wrap justify-center gap-2.5 py-0.5"
                      dir="rtl"
                    >
                      {trayBatch.map((tile) => {
                        const isBad = badTileUid === tile.uid;
                        const isHint = hintTileUid === tile.uid;
                        const isDraggingThis =
                          dragState?.active && dragState.tile.uid === tile.uid;
                        return (
                          <button
                            key={tile.uid}
                            type="button"
                            onPointerDown={(e) => {
                              if (e.button !== 0 && e.pointerType === 'mouse') return;
                              setDragState({
                                tile,
                                startX: e.clientX,
                                startY: e.clientY,
                                x: e.clientX,
                                y: e.clientY,
                                active: false,
                              });
                            }}
                            style={{
                              touchAction: 'none',
                              opacity: isDraggingThis ? 0.35 : 1,
                            }}
                            className={`ac-opt select-none cursor-grab active:cursor-grabbing ${
                              isBad ? 'animate-shake bad' : ''
                            } ${isHint ? 'hint' : ''}`}
                          >
                            {tile.text}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    wrongWordIndexSet.size > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] px-2.5 py-1.5 text-xs font-extrabold text-[#991b1b] dark:border-[#991b1b]/60 dark:bg-[#7f1d1d]/25 dark:text-[#fecaca]">
                        <span>{wrongWordIndexSet.size} kata bertanda merah pernah keliru</span>
                        <button
                          type="button"
                          onClick={clearHifdzWrongMarks}
                          className="cursor-pointer rounded-md bg-white/80 px-2 py-0.5 text-xs font-extrabold underline dark:bg-black/25"
                        >
                          Hapus Tanda
                        </button>
                      </div>
                    )
                  )}

                  <div data-tour="hifdz-tray-actions" className="grid grid-cols-3 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => initHifdzMode(mode)}
                      className="ac-btn ac-btn--blue !min-h-10 !rounded-2xl !px-2 !py-1 !text-xs sm:!text-sm"
                    >
                      <AppIcon name="dice" size={16} />
                      <span>{allAssembled ? 'Tes Ulang' : 'Acak'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkMemorized}
                      className="ac-btn !min-h-10 !rounded-2xl !px-2 !py-1 !text-xs sm:!text-sm"
                    >
                      <AppIcon name="check" size={16} />
                      <span>Hafal</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkNotYet}
                      className="ac-btn ac-btn--red !min-h-10 !rounded-2xl !px-2 !py-1 !text-xs sm:!text-sm"
                    >
                      <AppIcon name="repeat" size={16} />
                      <span>Ulangi</span>
                    </button>
                  </div>
                </section>
              )
            )}
          </div>

          {/* Left Column on Desktop: Modes Bar + Mushaf Page or Terjemah/Tafsir */}
          <div className="contents lg:order-1 lg:col-span-7 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:gap-2">
            {viewMode === 'terjemah' ? (
              <div className="order-2 min-h-0 flex-1 overflow-y-auto pr-0.5 lg:order-none">
                <TafsirView
                  pageAyahs={ayahRefs}
                  localArabicByAyah={localArabicByAyah}
                  translations={index.translations}
                  selectedTafsir={player.tafsirId}
                  onChangeTafsir={(id: TafsirEditionId) =>
                    onUpdateProgress((p) => ({ ...p, tafsirId: id }))
                  }
                  qariCode={player.qari}
                  highlightedAyah={murottalActiveAyah}
                />
              </div>
            ) : (
              <>
                {/* Mode Segmented Bar */}
                <div data-tour="hifdz-modes" className="ac-seg order-2 flex-none !p-1 lg:order-none">
                  {[
                    { id: 0 as HifdzMode, label: 'Baca', icon: 'book' as const },
                    { id: 1 as HifdzMode, label: 'Sebagian', icon: 'eyeoff' as const },
                    { id: 2 as HifdzMode, label: 'Semua', icon: 'brain' as const },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => initHifdzMode(tab.id)}
                      className={`ac-seg-btn !py-1.5 !text-[13px] ${mode === tab.id ? 'on' : ''}`}
                    >
                      <AppIcon name={tab.icon} size={16} />
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>

                {/* Independently Scrollable Mushaf Page (supports swipe left-to-right for next page) */}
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
                      if (dx > 0 && nextId) navigateUnit(nextId, 'next');
                      else if (dx < 0 && prevId) navigateUnit(prevId, 'prev');
                    }
                  }}
                  className={`order-3 flex min-h-0 flex-1 flex-col overflow-hidden lg:order-none ${
                    pageTurnDir === 'next' ? 'animate-page-next' : 'animate-page-prev'
                  }`}
                >
                  <MushafView
                    unit={unit}
                    basmalah={index.basmalah}
                    wordLocations={wordLocations}
                    hiddenWordIndices={hiddenSet}
                    activeWordIndex={activeTargetWordIndex}
                    dragOverWordIndex={dragOverWordIdx}
                    highlightedGroup={mode === 0 ? highlightedGroup : null}
                    highlightedAyah={murottalActiveAyah}
                    wrongWordIndices={wrongWordIndexSet}
                    scrollRef={mushafScrollRef}
                    className="h-full"
                    onWordClick={(loc) => {
                      if (mode === 0) {
                        setHighlightedGroup(loc.ayahGroup);
                        setMurottalSelectedAyah({ surah: loc.surah, ayah: loc.ayah });
                      }
                    }}
                    onAyahClick={(surah, ayah, groupIndex) => {
                      if (mode === 0) {
                        setHighlightedGroup(groupIndex);
                      }
                      setMurottalSelectedAyah({ surah, ayah });
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Floating Drag Ghost */}
        {dragState?.active && (
          <div
            className="ac-opt pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 scale-105 shadow-2xl"
            style={{
              left: dragState.x,
              top: dragState.y,
            }}
            dir="rtl"
          >
            {dragState.tile.text}
          </div>
        )}

        {/* Completion Modal */}
        {doneModal && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
            {Array.from({ length: 32 }, (_, i) => (
              <i
                key={i}
                className="confetti-piece"
                style={{
                  left: `${(i * 3.1) % 100}%`,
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
              <h2 className="mt-1 text-[30px] font-extrabold">
                MasyaAllah{player.name ? `, ${player.name}` : ''}!
              </h2>
              <p className="mt-1 font-bold opacity-85">
                {doneModal.firstTime
                  ? `${unit.t} sudah dihafal`
                  : `Muraja’ah ${unit.t} selesai`}
              </p>
              <p className="mt-2 flex items-center justify-center gap-3 font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="coin" size={18} /> +{doneModal.gain}
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="check" size={18} /> {player.hd}/{index.allIds.length}
                </span>
              </p>
              <div className="mt-4 space-y-2.5">
                {nextId > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectUnit(nextId)}
                    className="ac-btn w-full"
                  >
                    Berikutnya ›
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDoneModal(null);
                    onSelectUnit(null);
                  }}
                  className="ac-btn ac-btn--blue w-full"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- HIFDZ LEVEL SELECTOR WITHIN JUZ ---
  if (selectedJuz !== null) {
    const ids = index.juzLevels[selectedJuz] ?? [];
    const doneInJuz = ids.filter((id) => player.hf[id]?.s === 2).length;
    return (
      <div className="space-y-3">
        <div className="sticky top-[58px] z-20 space-y-2 rounded-[22px] border-2 border-white/75 bg-[var(--card)]/95 p-2.5 shadow-sm backdrop-blur-md sm:top-[66px] lg:top-[76px] dark:border-white/15">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectedJuz(null)} className="ac-sq">
              ←
            </button>
            <div className="flex-1 text-center">
              <h2 className="text-[26px] leading-tight font-extrabold sm:text-[30px]">
                Hifdz Juz {selectedJuz}
              </h2>
              <small className="text-xs font-bold opacity-85 tabular-nums sm:text-sm">
                {doneInJuz}/{ids.length} level sudah hafal
              </small>
            </div>
            <div className="w-[46px]" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-[var(--soft)]/80 px-2.5 py-1.5 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1">
              <AppIcon name="circ" size={15} /> Belum
            </span>
            <span className="inline-flex items-center gap-1">
              <AppIcon name="yel" size={15} /> Menghafal
            </span>
            <span className="inline-flex items-center gap-1">
              <AppIcon name="check" size={15} /> Hafal
            </span>
            <span className="inline-flex items-center gap-1">
              <AppIcon name="repeat" size={15} /> Ulangi
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-6 lg:gap-3.5">
          {ids.map((id, idx) => {
            const u = index.units[id];
            const rec = player.hf[id];
            const wrongCount = rec?.w?.filter((k) => k.startsWith('w:')).length ?? 0;
            const isDue = dueIds.includes(id);
            const statusIconName = !rec
              ? ('circ' as const)
              : rec.s === 1
                ? ('yel' as const)
                : isDue
                  ? ('repeat' as const)
                  : ('check' as const);
            const surahMeta = SURAHS[u.s[0] - 1];
            return (
              <button
                key={id}
                type="button"
                data-tour={idx === 0 ? 'hifdz-first-card' : undefined}
                onClick={() => onSelectUnit(id)}
                className={`ac-jz grid justify-items-center gap-0.5 hover:-translate-y-0.5 ${
                  rec?.s === 2 ? 'dn' : rec ? 'ip' : ''
                }`}
              >
                <small className="text-xs font-bold opacity-80">
                  {u.k === 's' ? 'Surat' : 'Hal.'}
                </small>
                <b className="text-[30px] leading-none font-extrabold tabular-nums">
                  {u.k === 's' ? u.no : id}
                </b>
                <span className="py-0.5">
                  <AppIcon name={statusIconName} size={22} />
                </span>
                <small className="max-w-full truncate text-xs font-bold opacity-85">
                  {surahMeta?.id ?? ''}
                </small>
                {wrongCount > 0 && (
                  <small className="text-xs font-extrabold text-[#dc2626] dark:text-[#fca5a5]">
                    {wrongCount} kata keliru
                  </small>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- HIFDZ 30 JUZ OVERVIEW ---
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-center lg:gap-4">
        <section
          className={`flex items-center gap-3 rounded-[28px] border-2 border-white/40 bg-gradient-to-br from-[#63b2f2] to-[#3b82f6] p-4 text-white shadow-[0_8px_0_#2563eb,var(--sh)] ${
            dueIds.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'
          }`}
        >
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/20">
            <AppIcon name="book" size={38} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[26px] leading-tight font-extrabold text-white">Hifdz Qur’an</h2>
            <p className="text-sm font-bold opacity-95">
              Baca, dengarkan murottal, lalu uji hafalan ayat sedikit demi sedikit!
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="check" size={12} /> {player.hd}/{index.allIds.length} Hafal
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 tabular-nums">
                <AppIcon name="repeat" size={12} /> {dueIds.length} Muraja’ah
              </span>
            </div>
          </div>
        </section>

        {dueIds.length > 0 && (
          <button
            type="button"
            data-tour="hifdz-due"
            onClick={() => onSelectUnit(dueIds[0])}
            className="ac-btn ac-btn--orange w-full hover:-translate-y-0.5 lg:col-span-4 lg:h-full"
          >
            <AppIcon name="repeat" size={20} />
            <span>{dueIds.length} halaman perlu diulang</span>
          </button>
        )}
      </div>

      <MurottalPlayer
        qariCode={player.qari}
        onChangeQari={(code) => onUpdateProgress((prev) => ({ ...prev, qari: code }))}
        defaultSourceMode="custom"
        showSummaryBar
        enableTourAttrs={false}
      />

      <div className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 sm:gap-3.5 lg:grid-cols-6 lg:gap-4">
        {Array.from({ length: 30 }, (_, idx) => {
          const juz = idx + 1;
          const ids = index.juzLevels[juz] ?? [];
          const done = ids.filter((id) => player.hf[id]?.s === 2).length;
          const startSurah = SURAHS[index.juzStarts[idx][0] - 1];
          const isFull = done === ids.length && ids.length > 0;
          const isJuzAmma = juz === 30 && !isFull;
          const hasTopTag = isFull || isJuzAmma;
          return (
            <button
              key={juz}
              type="button"
              data-tour={idx === 0 ? 'hifdz-first-card' : undefined}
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
                {done}/{ids.length} level
              </small>
              <div className="ac-bar mt-1 !h-2">
                <i style={{ width: `${(done / Math.max(1, ids.length)) * 100}%` }} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
