import { useEffect, useMemo, useRef, useState } from 'react';
import { getAyahAudioUrl } from '../lib/audio';
import { SURAHS, TAFSIR_EDITIONS } from '../lib/mushaf';
import type { PageAyahRef, SurahDetailApi, TafsirEditionId } from '../types/quran';
import { AppIcon } from './AppIcon';

interface TafsirViewProps {
  pageAyahs: PageAyahRef[];
  localArabicByAyah?: Record<string, string>;
  translations: string[][];
  selectedTafsir: TafsirEditionId;
  onChangeTafsir: (id: TafsirEditionId) => void;
  qariCode: string;
  highlightedAyah?: { surah: number; ayah: number } | null;
}

async function fetchJsonSafely<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function TafsirView({
  pageAyahs,
  localArabicByAyah,
  translations,
  selectedTafsir,
  onChangeTafsir,
  qariCode,
  highlightedAyah,
}: TafsirViewProps) {
  const [showLatin, setShowLatin] = useState(false);
  const [surahDetailsMap, setSurahDetailsMap] = useState<Record<number, SurahDetailApi>>({});
  const [tafsirMap, setTafsirMap] = useState<Record<string, Record<string, string>>>({});
  const [loadingAyahs, setLoadingAyahs] = useState<Set<string>>(new Set());
  // Default empty so tafsir is cleanly hidden until user toggles all or per-ayah
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  // Deduplicate surah:ayah refs while preserving page order
  const uniqueAyahs = useMemo(() => {
    const seen = new Set<string>();
    const list: PageAyahRef[] = [];
    for (const ref of pageAyahs) {
      const key = `${ref.surah}:${ref.ayah}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(ref);
      }
    }
    return list;
  }, [pageAyahs]);

  // Distinct surahs appearing on this Hifdz page
  const pageSurahs = useMemo(() => {
    const set = new Set<number>();
    uniqueAyahs.forEach((a) => set.add(a.surah));
    return [...set];
  }, [uniqueAyahs]);

  // Reset expanded tafsirs cleanly whenever the active Hifdz page changes
  useEffect(() => {
    setExpandedKeys(new Set());
    setPlayingKey(null);
    if (audioRef.current) audioRef.current.pause();
  }, [uniqueAyahs]);

  // Fetch API details (full Arabic text + Latin transliteration) for surahs on this page
  useEffect(() => {
    let cancelled = false;
    pageSurahs.forEach((sNo) => {
      if (surahDetailsMap[sNo]) return;
      void (async () => {
        let data = await fetchJsonSafely<SurahDetailApi>(`/api/surah/${sNo}`);
        if (!data?.ayat) {
          const upstream = await fetchJsonSafely<{ data?: SurahDetailApi }>(
            `https://equran.id/api/v2/surat/${sNo}`,
          );
          data = upstream?.data ?? null;
        }
        if (!cancelled && data?.ayat) {
          setSurahDetailsMap((prev) => ({ ...prev, [sNo]: data }));
        }
      })();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSurahs]);

  const fetchAyahTafsir = async (s: number, a: number) => {
    const key = `${s}:${a}`;
    if (tafsirMap[key] || loadingAyahs.has(key)) return;

    setLoadingAyahs((prev) => new Set(prev).add(key));
    try {
      const json = await fetchJsonSafely<{ tafsirs?: Record<string, string> }>(`/api/tafsir/${s}/${a}`);
      if (json?.tafsirs && Object.keys(json.tafsirs).length > 0) {
        setTafsirMap((prev) => ({ ...prev, [key]: json.tafsirs! }));
        return;
      }

      // Direct CDN fallback when running on static hosting without Express /api/*
      const cdnSlugs: Array<{ id: string; slug: string }> = [
        { id: 'al_mukhtasar', slug: 'indonesian-mokhtasar' },
        { id: 'saadi', slug: 'id-tafsir-as-saadi' },
        { id: 'jalalain', slug: 'in-tafsir-jalalayn' },
      ];
      const cdnResults = await Promise.all(
        cdnSlugs.map(async ({ id, slug }) => {
          const list = await fetchJsonSafely<Array<{ ayah?: number; text?: string }>>(
            `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${slug}/${s}.json`,
          );
          if (!Array.isArray(list) || list.length === 0) return [id, ''] as const;
          const item = list.find((x) => x.ayah === a) ?? list[a - 1];
          return [id, item?.text?.trim() ?? ''] as const;
        }),
      );
      const fallbackTafsirs: Record<string, string> = {};
      for (const [id, text] of cdnResults) {
        if (text) fallbackTafsirs[id] = text;
      }
      if (Object.keys(fallbackTafsirs).length > 0) {
        setTafsirMap((prev) => ({ ...prev, [key]: fallbackTafsirs }));
      }
    } finally {
      setLoadingAyahs((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  // Lazy-fetch tafsir only for expanded ayahs
  useEffect(() => {
    expandedKeys.forEach((key) => {
      const [sStr, aStr] = key.split(':');
      const s = Number(sStr);
      const a = Number(aStr);
      if (s > 0 && a > 0) {
        void fetchAyahTafsir(s, a);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedKeys]);

  const allExpanded =
    uniqueAyahs.length > 0 &&
    uniqueAyahs.every((ref) => expandedKeys.has(`${ref.surah}:${ref.ayah}`));

  const handleToggleAllTafsir = () => {
    if (expandedKeys.size > 0) {
      // Hide tafsir for all ayahs
      setExpandedKeys(new Set());
    } else {
      // Show tafsir for all ayahs on this page
      setExpandedKeys(new Set(uniqueAyahs.map((ref) => `${ref.surah}:${ref.ayah}`)));
    }
  };

  const toggleExpandAyah = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleTogglePlayAyah = (surah: number, ayah: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const key = `${surah}:${ayah}`;

    if (playingKey === key) {
      audio.pause();
      setPlayingKey(null);
      return;
    }

    audio.src = getAyahAudioUrl(surah, ayah, qariCode);
    setPlayingKey(key);
    audio.play().catch(() => setPlayingKey(null));
  };

  const activeEdition = TAFSIR_EDITIONS.find((e) => e.id === selectedTafsir) ?? TAFSIR_EDITIONS[0];

  return (
    <div className="space-y-2.5 pb-2">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingKey(null)}
        onError={() => setPlayingKey(null)}
      />

      {/* Sticky Tafsir Selector + Hide/Show All Tafsir Control Card */}
      <section className="ac-card sticky top-0 z-10 space-y-2 bg-[var(--card)]/95 !p-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-[200px] flex-1 flex-col gap-0.5 text-xs font-extrabold sm:text-sm">
            <span className="opacity-80">Kitab Tafsir (Default: Ibnu Katsir)</span>
            <select
              value={selectedTafsir}
              onChange={(e) => onChangeTafsir(e.target.value as TafsirEditionId)}
              className="h-9 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2.5 text-xs font-extrabold text-[var(--ink)] sm:text-sm"
            >
              {TAFSIR_EDITIONS.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={handleToggleAllTafsir}
            className={`ac-pill cursor-pointer !px-3 !py-1 !text-xs sm:!text-sm ${
              expandedKeys.size > 0 ? '!bg-[#7cb518] !text-white !border-[#92d034]' : ''
            }`}
          >
            <AppIcon name={expandedKeys.size > 0 ? 'eyeoff' : 'tafsir'} size={15} />
            <span>
              {expandedKeys.size > 0
                ? 'Sembunyikan Semua Tafsir'
                : allExpanded
                  ? 'Sembunyikan Semua Tafsir'
                  : `Tampilkan Tafsir Semua (${uniqueAyahs.length} ayat)`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowLatin((v) => !v)}
            className="ac-pill cursor-pointer !px-2.5 !py-1 !text-xs sm:!text-sm"
          >
            <AppIcon name={showLatin ? 'eye' : 'eyeoff'} size={14} />
            <span>{showLatin ? 'Latin: ON' : 'Latin: OFF'}</span>
          </button>
        </div>
      </section>

      {/* Page-Synced Ayahs + Terjemah + Collapsible Tafsir */}
      {uniqueAyahs.map((ref) => {
        const key = `${ref.surah}:${ref.ayah}`;
        const surahMeta = SURAHS[ref.surah - 1];
        const apiAyah = surahDetailsMap[ref.surah]?.ayat.find(
          (a) => a.nomorAyat === ref.ayah,
        );
        const arabicText = localArabicByAyah?.[key] || apiAyah?.teksArab || '';
        const instantTranslation = translations[ref.surah - 1]?.[ref.ayah - 1] ?? '';
        const translationText = apiAyah?.teksIndonesia ?? instantTranslation;

        const isExpanded = expandedKeys.has(key);
        const isLoadingTafsir = loadingAyahs.has(key);
        const tafsirText = tafsirMap[key]?.[selectedTafsir] ?? '';
        const isPlaying = playingKey === key;
        const isMurottalActive =
          highlightedAyah?.surah === ref.surah && highlightedAyah?.ayah === ref.ayah;

        return (
          <article
            key={key}
            className={`ac-page space-y-2 !p-3.5 transition ${
              isMurottalActive ? 'ring-3 ring-[#f59e0b]' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--soft)] pb-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[var(--gold)] bg-[#fff0bd] px-2.5 text-xs font-extrabold tabular-nums text-[#8a5c00] sm:text-sm">
                  {surahMeta?.id ?? ref.surah} : {ref.ayah}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleTogglePlayAyah(ref.surah, ref.ayah)}
                  className={`ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs sm:!text-sm ${
                    isPlaying ? '!bg-[#4a9be0] !text-white' : ''
                  }`}
                >
                  <AppIcon name={isPlaying ? 'pause' : 'spk'} size={14} />
                  <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleExpandAyah(key)}
                  className="ac-pill cursor-pointer !px-2.5 !py-0.5 !text-xs sm:!text-sm"
                >
                  {isExpanded
                    ? `▲ Sembunyikan Tafsir`
                    : `▼ ${activeEdition.shortName}`}
                </button>
              </div>
            </div>

            {arabicText && (
              <p
                dir="rtl"
                style={{ wordSpacing: '0.24em' }}
                className="font-uth text-right text-[24px] leading-[2.05] text-[var(--ink)] sm:text-[26px]"
              >
                {arabicText}
              </p>
            )}

            {showLatin && apiAyah?.teksLatin && (
              <p className="font-body text-sm font-semibold italic opacity-80">
                {apiAyah.teksLatin}
              </p>
            )}

            <div className="rounded-2xl bg-[var(--soft)] p-3 text-[var(--ink)]">
              <b className="block text-xs text-[var(--gd)] dark:text-[#9ee067]">
                Terjemah Bahasa Indonesia
              </b>
              <p className="font-body mt-0.5 text-[15px] leading-relaxed sm:text-base">
                {translationText || 'Memuat terjemahan…'}
              </p>
            </div>

            {isExpanded && (
              <div className="rounded-2xl border-2 border-[#bae6fd] bg-white/90 p-3 text-[#1e293b] dark:border-[#2d5a7b] dark:bg-[#1a2730] dark:text-[#e2e8f0]">
                <b className="flex items-center gap-1.5 text-xs text-[#0369a1] dark:text-[#7dd3fc] sm:text-sm">
                  <AppIcon name="tafsir" size={15} />
                  <span>
                    {activeEdition.name} ({activeEdition.author})
                  </span>
                </b>
                {isLoadingTafsir ? (
                  <p className="mt-1.5 text-xs font-bold opacity-75 sm:text-sm">
                    Memuat {activeEdition.name}…
                  </p>
                ) : tafsirText ? (
                  <div className="font-body mt-1.5 space-y-2 text-[15px] leading-relaxed sm:text-base">
                    {tafsirText.split(/\n{2,}/).map((para, pIdx) => (
                      <p key={pIdx} className="whitespace-pre-line">
                        {para}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs opacity-75 sm:text-sm">
                    Tafsir untuk ayat ini tidak tersedia pada edisi terpilih. Silakan pilih edisi tafsir lainnya di atas.
                  </p>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
