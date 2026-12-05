import { useLayoutEffect, useRef, useState, type Ref } from 'react';
import { SURAHS } from '../lib/mushaf';
import type { MushafLineTuple, MushafUnit, WordLocation } from '../types/quran';

interface MushafViewProps {
  unit: MushafUnit;
  basmalah: string;
  wordLocations: WordLocation[];
  hiddenWordIndices?: Set<number>;
  activeWordIndex?: number | null;
  dragOverWordIndex?: number | null;
  ghostMode?: boolean;
  highlightedGroup?: number | null;
  highlightedAyah?: { surah: number; ayah: number } | null;
  wrongWordIndices?: Set<number>;
  onWordClick?: (loc: WordLocation) => void;
  onAyahClick?: (surah: number, ayah: number, groupIndex: number) => void;
  scrollRef?: Ref<HTMLDivElement>;
  className?: string;
}

export function MushafView({
  unit,
  basmalah,
  wordLocations,
  hiddenWordIndices,
  activeWordIndex,
  dragOverWordIndex,
  ghostMode = false,
  highlightedGroup,
  highlightedAyah,
  wrongWordIndices,
  onWordClick,
  onAyahClick,
  scrollRef,
  className = '',
}: MushafViewProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(440);

  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setBoardWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (activeWordIndex === null || activeWordIndex === undefined) return;
    const el = boardRef.current?.querySelector(`[data-word-index="${activeWordIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeWordIndex]);

  // Match original Mushaf proportions while keeping uniform font size and comfortable word spacing
  const idealFontSize = Math.min(31, Math.max(21, Math.round((boardWidth / 15.6) * 10) / 10));
  const baseGapEm = boardWidth < 460 ? 0.17 : 0.24;
  const [pageFontPx, setPageFontPx] = useState<number>(idealFontSize);

  // Measure every Madinah line on the page and compute ONE uniform pageFontPx
  // so every line keeps exact 15-line Madinah Standard breaks without per-line size jumps.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || boardWidth <= 0) return;

    const lineEls = Array.from(board.querySelectorAll<HTMLElement>('[data-mushaf-line="1"]'));
    if (lineEls.length === 0) {
      setPageFontPx(idealFontSize);
      return;
    }

    let minRatio = 1;
    for (const el of lineEls) {
      el.style.fontSize = `${idealFontSize.toFixed(2)}px`;
      el.style.columnGap = `${baseGapEm}em`;
      if (el.scrollWidth > boardWidth + 1) {
        const ratio = boardWidth / el.scrollWidth;
        if (ratio < minRatio) minRatio = ratio;
      }
    }

    const uniformPx =
      minRatio < 1
        ? Math.max(15, Math.floor(idealFontSize * minRatio * 0.99 * 10) / 10)
        : idealFontSize;

    for (const el of lineEls) {
      el.style.fontSize = `${uniformPx.toFixed(2)}px`;
    }
    setPageFontPx(uniformPx);
  }, [unit.id, boardWidth, idealFontSize, baseGapEm, hiddenWordIndices, wrongWordIndices]);

  let wordCounter = 0;
  let groupCounter = 0;

  const renderLine = (line: MushafLineTuple, lineIdx: number) => {
    if (line[0] === 3) {
      return (
        <div
          key={`div-${lineIdx}`}
          className="font-display my-1.5 border-t-2 border-dashed border-[var(--soft)] pt-1 text-center text-sm font-bold opacity-70"
        >
          hal {line[1]}
        </div>
      );
    }

    if (line[0] === 0) {
      const surahMeta = SURAHS[line[1] - 1];
      return (
        <div key={`ban-${lineIdx}`} className="my-1.5 w-full">
          <div
            className="flex w-full items-center justify-between px-3.5 py-1 text-white"
            style={{
              borderRadius: '0.35em',
              background: 'linear-gradient(#8fd14f, #5fb63a)',
              border: '2px solid rgba(255,255,255,0.55)',
              boxShadow: '0 3px 0 #3f8f2a',
            }}
          >
            <span className="font-display text-sm font-extrabold sm:text-base" dir="ltr">
              {surahMeta?.no}. {surahMeta?.id}
            </span>
            <span
              className="font-uth leading-[1.38]"
              style={{ fontSize: `${Math.max(21, Math.min(29, Math.round(pageFontPx * 1.04)))}px` }}
            >
              {surahMeta?.arBanner ?? ''}
            </span>
          </div>
        </div>
      );
    }

    if (line[0] === 1) {
      return (
        <div
          key={`bis-${lineIdx}`}
          className="mushaf-line mushaf-line--center text-[#5b8f0c] dark:text-[#9ee067]"
          style={{ fontSize: `${pageFontPx.toFixed(2)}px` }}
        >
          {basmalah}
        </div>
      );
    }

    const widthPct = line[1];
    const isFullWidth = widthPct >= 95;
    const startW = wordCounter;
    const startG = groupCounter;
    for (const tok of line.slice(3)) {
      if (typeof tok === 'number') groupCounter++;
      else wordCounter++;
    }

    let wCursor = startW;
    let gCursor = startG;

    return (
      <div
        key={`ln-${lineIdx}`}
        data-mushaf-line="1"
        className="mushaf-line"
        style={{
          width: isFullWidth ? '100%' : 'fit-content',
          minWidth: !isFullWidth ? `${widthPct}%` : undefined,
          maxWidth: '100%',
          justifyContent: 'space-between',
          columnGap: `${baseGapEm}em`,
          fontSize: `${pageFontPx.toFixed(2)}px`,
        }}
      >
        {line.slice(3).map((token, idx) => {
          if (typeof token === 'number') {
            const groupIdx = gCursor;
            gCursor++;
            const refLoc = wordLocations.find((w) => w.ayahGroup === groupIdx);
            const surahNo = refLoc?.surah ?? 1;
            const isHl =
              highlightedGroup === groupIdx ||
              (highlightedAyah &&
                highlightedAyah.surah === surahNo &&
                highlightedAyah.ayah === token);

            return (
              <button
                key={`ay-${idx}-${token}`}
                type="button"
                onClick={() => onAyahClick?.(surahNo, token, groupIdx)}
                title={`QS. ${SURAHS[surahNo - 1]?.id ?? surahNo} : ${token}`}
                aria-label={`Ayat ${token}`}
                className="font-display relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-2 font-extrabold tabular-nums transition"
                style={{
                  fontSize: '0.44em',
                  minWidth: '2.1em',
                  height: '2.1em',
                  padding: '0 0.25em',
                  lineHeight: 1,
                  borderColor: isHl ? '#f59e0b' : 'var(--gold)',
                  background: isHl
                    ? 'radial-gradient(#fff3b0, #ffd84d)'
                    : 'radial-gradient(#fffdf2, #fff0bd)',
                  color: '#8a5c00',
                }}
              >
                {token}
              </button>
            );
          }

          const wordIdx = wCursor;
          wCursor++;
          const loc = wordLocations[wordIdx];
          const isHidden = hiddenWordIndices?.has(wordIdx) ?? false;
          const isActiveSlot = activeWordIndex === wordIdx;
          const isDragOver = dragOverWordIndex === wordIdx;
          const isWrongWord = wrongWordIndices?.has(wordIdx) ?? false;
          const isGroupHl =
            loc &&
            (highlightedGroup === loc.ayahGroup ||
              (highlightedAyah &&
                highlightedAyah.surah === loc.surah &&
                highlightedAyah.ayah === loc.ayah));

          if (isHidden) {
            return (
              <button
                key={`w-${wordIdx}`}
                type="button"
                data-word-index={wordIdx}
                onClick={() => loc && onWordClick?.(loc)}
                aria-label={`Kata tersembunyi ke-${wordIdx + 1}`}
                className={`mushaf-slot ${ghostMode ? 'mushaf-slot--ghost' : ''} ${
                  isActiveSlot ? 'mushaf-slot--active' : ''
                } ${isDragOver ? 'mushaf-slot--dragover' : ''} ${
                  isWrongWord ? 'mushaf-slot--wrong' : ''
                } ${onWordClick ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {token}
              </button>
            );
          }

          return (
            <span
              key={`w-${wordIdx}`}
              data-word-index={wordIdx}
              onClick={() => loc && onWordClick?.(loc)}
              className={`animate-word-pop inline-block rounded-md transition-colors ${
                onWordClick ? 'cursor-pointer hover:bg-[#e9f3dc]/80 dark:hover:bg-white/10' : ''
              } ${
                isGroupHl
                  ? 'rounded-md bg-[#fff3b0] px-[0.06em] text-[#2b2a1f]'
                  : isWrongWord
                    ? 'rounded-md bg-[#fee2e2] px-[0.08em] text-[#b91c1c] ring-1 ring-[#ef4444]/65 dark:bg-[#7f1d1d]/45 dark:text-[#fecaca]'
                    : ''
              }`}
            >
              {token}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <div className={`ac-page flex min-h-0 flex-col overflow-hidden !p-1.5 sm:!p-2.5 ${className}`}>
      {wrongWordIndices && wrongWordIndices.size > 0 && (
        <div
          role="note"
          className="mx-1 mt-1 mb-1.5 flex shrink-0 items-center gap-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] px-3 py-1.5 text-xs font-extrabold text-[#991b1b] dark:border-[#991b1b]/60 dark:bg-[#7f1d1d]/25 dark:text-[#fecaca]"
        >
          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full bg-[#e5484d]" />
          <span>{wrongWordIndices.size} kata bertanda merah pernah keliru sebelumnya</span>
        </div>
      )}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2 sm:px-3.5 sm:py-2.5"
      >
        <div
          ref={boardRef}
          className="mushaf-board mx-auto w-full"
          style={{ fontSize: `${pageFontPx.toFixed(2)}px` }}
        >
          {unit.L.map((line, lineIdx) => renderLine(line, lineIdx))}
        </div>
      </div>
    </div>
  );
}
