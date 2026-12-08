import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppIcon } from './AppIcon';

export const GUIDE_HIDE_STORAGE_KEY = 'funquran_hide_guide';
const GUIDE_SEEN_PAGES_PREFIX = 'funquran_guide_seen_';

export type GuidePageKey =
  | 'dash'
  | 'fun-home'
  | 'fun-play'
  | 'hifdz-home'
  | 'hifdz-play'
  | 'game-home'
  | 'game-play'
  | 'prof';

function getHideStorageKey(uid?: string | null): string {
  return uid ? `${GUIDE_HIDE_STORAGE_KEY}_${uid}` : GUIDE_HIDE_STORAGE_KEY;
}

function getSeenPagesStorageKey(uid?: string | null): string {
  return uid ? `${GUIDE_SEEN_PAGES_PREFIX}${uid}` : `${GUIDE_SEEN_PAGES_PREFIX}guest`;
}

export function shouldShowGuideOnEntry(uid?: string | null): boolean {
  try {
    if (localStorage.getItem(GUIDE_HIDE_STORAGE_KEY) === '1') return false;
    if (uid && localStorage.getItem(getHideStorageKey(uid)) === '1') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveGuideHiddenPreference(hide: boolean, uid?: string | null): void {
  try {
    const key = getHideStorageKey(uid);
    if (hide) {
      localStorage.setItem(key, '1');
    } else {
      localStorage.removeItem(key);
      localStorage.removeItem(GUIDE_HIDE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function hasSeenGuidePage(pageKey: GuidePageKey, uid?: string | null): boolean {
  try {
    const raw = localStorage.getItem(getSeenPagesStorageKey(uid));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(parsed?.[pageKey]);
  } catch {
    return false;
  }
}

export function markGuidePageSeen(pageKey: GuidePageKey, uid?: string | null): void {
  try {
    const key = getSeenPagesStorageKey(uid);
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[pageKey] = true;
    localStorage.setItem(key, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

interface TourStepDef {
  selector: string;
  title: string;
  desc: string;
}

const TOUR_STEPS_BY_PAGE: Record<GuidePageKey, TourStepDef[]> = {
  dash: [
    {
      selector: '[data-tour="dash-goal"]',
      title: 'Target Harian',
      desc: 'Pantau jumlah kata yang sudah kamu susun hari ini dan hari aktifmu.',
    },
    {
      selector: '[data-tour="dash-resume-fun"]',
      title: 'Lanjut Main Terakhir',
      desc: 'Ketuk tombol ini untuk langsung melanjutkan level Fun Qur’an terakhirmu.',
    },
    {
      selector: '[data-tour="dash-due"]',
      title: 'Jadwal Muraja’ah',
      desc: 'Ketuk di sini jika ada halaman hafalan yang waktunya diulang.',
    },
    {
      selector: '[data-tour="dash-shortcuts"]',
      title: 'Menu Cepat Belajar',
      desc: 'Ketuk salah satu tombol ini untuk buka Fun Qur’an, Hifdz, atau Mini Game.',
    },
    {
      selector: '[data-tour="nav-theme"]',
      title: 'Tombol Tema',
      desc: 'Ketuk untuk ganti tampilan layar menjadi terang atau gelap.',
    },
    {
      selector: '[data-tour="nav-sound"]',
      title: 'Tombol Suara',
      desc: 'Ketuk untuk menyalakan atau mematikan efek suara game.',
    },
    {
      selector: '[data-tour="nav-help"]',
      title: 'Tombol Petunjuk (?)',
      desc: 'Ketuk tanda tanya ini kapan saja untuk melihat fungsi tombol di halaman mana pun.',
    },
  ],
  'fun-home': [
    {
      selector: '[data-tour="fun-mode"]',
      title: '1. Pilih Cara Main',
      desc: 'Pilih Susun Ayat untuk kata Arab, atau Susun Arti untuk terjemah kata.',
    },
    {
      selector: '[data-tour="fun-level"]',
      title: '2. Pilih Level',
      desc: 'Level 1 ada bayangan kata, Level 2 tanpa bayangan, dan Level 3 memakai timer otomatis.',
    },
    {
      selector: '[data-tour="fun-browse"]',
      title: 'Per Juz atau Per Surat',
      desc: 'Ketuk untuk memilih halaman berdasarkan Juz (1–30) atau daftar Surat (1–114).',
    },
    {
      selector: '[data-tour="fun-first-card"]',
      title: 'Kartu Juz / Level',
      desc: 'Ketuk salah satu kartu ini untuk membuka level dan mulai menyusun ayat.',
    },
  ],
  'fun-play': [
    {
      selector: '[data-tour="fun-play-choices"]',
      title: 'Pilihan Kata',
      desc: 'Ketuk kata berikutnya secara berurutan untuk mengisi ayat yang kosong.',
    },
    {
      selector: '[data-tour="fun-play-arti"]',
      title: 'Tombol Arti',
      desc: 'Ketuk untuk melihat terjemahan ayat yang sedang kamu susun.',
    },
    {
      selector: '[data-tour="fun-play-hint"]',
      title: 'Tombol Lampu Petunjuk',
      desc: 'Ketuk jika lupa—kata jawaban yang benar akan langsung ditandai.',
    },
    {
      selector: '[data-tour="fun-play-reset"]',
      title: 'Tombol Ulangi (↻)',
      desc: 'Ketuk untuk mengulang susunan ayat di halaman ini dari awal.',
    },
    {
      selector: '[data-tour="fun-play-nav"]',
      title: 'Pindah Halaman (‹ / ›)',
      desc: 'Ketuk panah ini untuk pindah ke halaman sebelum atau sesudahnya.',
    },
    {
      selector: '[data-tour="fun-play-exit"]',
      title: 'Tombol Keluar (✕)',
      desc: 'Ketuk untuk kembali ke menu daftar Juz atau Surat.',
    },
  ],
  'hifdz-home': [
    {
      selector: '[data-tour="hifdz-due"]',
      title: 'Jadwal Muraja’ah',
      desc: 'Ketuk tombol ini untuk mengulang halaman hafalan yang sudah waktunya dicek.',
    },
    {
      selector: '[data-tour="hifdz-first-card"]',
      title: 'Pilih Juz / Halaman',
      desc: 'Ketuk salah satu kartu ini untuk membaca dan mulai menghafal halamannya.',
    },
    {
      selector: '[data-tour="nav-help"]',
      title: 'Tombol Petunjuk (?)',
      desc: 'Ketuk tanda tanya kapan saja untuk melihat panduan di halaman yang sedang dibuka.',
    },
  ],
  'hifdz-play': [
    {
      selector: '[data-tour="hifdz-murottal-settings"]',
      title: 'Ikon Atur Murottal',
      desc: 'Ketuk ikon pengatur musik ini untuk memilih Qari, sumber bacaan (Halaman Ini atau Custom Surat & Ayat), dan pengulangan.',
    },
    {
      selector: '[data-tour="hifdz-murottal-repeat"]',
      title: 'Pilihan Surat, Ayat & Pengulangan',
      desc: 'Pilih rentang ayat halaman ini atau tentukan Surat & Ayat custom, lalu atur ulang per ayat, ulang rentang (1x–10x / ∞), serta tempo.',
    },
    {
      selector: '[data-tour="hifdz-murottal-play"]',
      title: 'Putar Murottal',
      desc: 'Ketuk untuk memutar atau menjeda bacaan Qari. Gunakan panah kiri dan kanan untuk pindah ayat.',
    },
    {
      selector: '[data-tour="hifdz-murottal-terjemah"]',
      title: 'Ikon Terjemah & Tafsir',
      desc: 'Ketuk ikon kitab ini untuk beralih antara tampilan Mushaf dan Terjemah + Tafsir ayat.',
    },
    {
      selector: '[data-tour="hifdz-modes"]',
      title: 'Mode Baca / Sebagian / Semua',
      desc: 'Pilih Baca untuk membaca biasa, lalu uji hafalan lewat mode Sebagian atau Semua.',
    },
    {
      selector: '[data-tour="hifdz-tray-actions"]',
      title: 'Tombol Hafalan',
      desc: 'Hitung bacaan 10x, acak kata, atau ketuk Aku hafal! jika sudah lancar.',
    },
    {
      selector: '[data-tour="hifdz-play-exit"]',
      title: 'Tombol Keluar (✕)',
      desc: 'Ketuk untuk kembali ke daftar Juz Hifdz.',
    },
  ],
  'game-home': [
    {
      selector: '[data-tour="game-scope"]',
      title: 'Cakupan & Level',
      desc: 'Pilih Juz soal lalu tentukan level: Santai (tanpa timer), Cepat, atau Kilat dengan timer otomatis.',
    },
    {
      selector: '[data-tour="game-level"]',
      title: 'Pilih Level',
      desc: 'Level lebih tinggi punya timer lebih menantang dengan pengali skor dan bonus koin lebih besar.',
    },
    {
      selector: '[data-tour="game-first-card"]',
      title: 'Pilih Mini Game',
      desc: 'Ketuk salah satu permainan kuis ini untuk mulai bermain dan meraih koin.',
    },
  ],
  'game-play': [
    {
      selector: '[data-tour="game-play-audio"]',
      title: 'Tombol Dengar',
      desc: 'Ketuk untuk mendengarkan bacaan murottal dari ayat pada soal.',
    },
    {
      selector: '[data-tour="game-play-hint"]',
      title: 'Tombol Bantu',
      desc: 'Ketuk untuk menampilkan arti ayat sebagai petunjuk jawaban.',
    },
    {
      selector: '[data-tour="game-play-options"]',
      title: 'Pilihan Jawaban',
      desc: 'Ketuk satu kartu jawaban yang paling tepat sebelum waktu atau nyawa habis.',
    },
    {
      selector: '[data-tour="game-play-exit"]',
      title: 'Tombol Keluar (✕)',
      desc: 'Ketuk untuk kembali ke daftar Mini Game.',
    },
  ],
  prof: [
    {
      selector: '[data-tour="prof-subtabs"]',
      title: 'Menu Bagian Profil',
      desc: 'Pindah antara Profil akun, Kompetisi teman, Statistik, dan Lencana prestasi.',
    },
    {
      selector: '[data-tour="prof-avatar"]',
      title: 'Nama & Avatar Robot',
      desc: 'Atur nama panggilan, warna robot, dan topi favoritmu di sini.',
    },
    {
      selector: '[data-tour="prof-settings"]',
      title: 'Pengaturan Suara & Tema',
      desc: 'Ketuk untuk menyalakan/matikan suara dan mengubah tema terang atau gelap.',
    },
    {
      selector: '[data-tour="prof-comp-code"]',
      title: 'Kode Teman Saya',
      desc: 'Salin kode ini dan bagikan ke teman agar mereka bisa menambahkanmu.',
    },
    {
      selector: '[data-tour="prof-comp-search"]',
      title: 'Cari & Tambah Teman',
      desc: 'Masukkan kode milik teman lalu ketuk Cari untuk mengirim undangan pertemanan.',
    },
  ],
};

interface ResolvedTourStep extends TourStepDef {
  element: HTMLElement;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuideModalProps {
  open: boolean;
  pageKey: GuidePageKey;
  uid?: string | null;
  onClose: (dontShowAgain: boolean) => void;
}

function isVisibleElement(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function GuideModal({ open, pageKey, uid, onClose }: GuideModalProps) {
  const [steps, setSteps] = useState<ResolvedTourStep[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [cardHeight, setCardHeight] = useState(210);
  const [dontShowAgain, setDontShowAgain] = useState(() => !shouldShowGuideOnEntry(uid));
  const cardRef = useRef<HTMLDivElement | null>(null);

  const collectSteps = useCallback(() => {
    const candidates = TOUR_STEPS_BY_PAGE[pageKey] ?? TOUR_STEPS_BY_PAGE.dash;
    const resolved: ResolvedTourStep[] = [];
    for (const def of candidates) {
      const els = document.querySelectorAll<HTMLElement>(def.selector);
      const visibleEl = Array.from(els).find((el) => isVisibleElement(el));
      if (visibleEl) {
        resolved.push({ ...def, element: visibleEl });
      }
    }
    if (resolved.length === 0) {
      const fallbackEls = document.querySelectorAll<HTMLElement>(
        '[data-tour="nav-help"], [data-tour="gameplay-help"]',
      );
      const fallbackHelp = Array.from(fallbackEls).find((el) => isVisibleElement(el));
      if (fallbackHelp) {
        resolved.push({
          selector: '[data-tour="nav-help"]',
          title: 'Tombol Petunjuk (?)',
          desc: 'Ketuk tanda tanya ini kapan saja untuk melihat fungsi tombol di halaman ini.',
          element: fallbackHelp,
        });
      }
    }
    setSteps(resolved);
    setStepIdx(0);
  }, [pageKey]);

  useEffect(() => {
    if (!open) return;
    setDontShowAgain(!shouldShowGuideOnEntry(uid));
    if (pageKey === 'hifdz-play') {
      const settingsBtn = document.querySelector<HTMLButtonElement>(
        '[data-tour="hifdz-murottal-settings"][aria-expanded="false"]',
      );
      if (settingsBtn && isVisibleElement(settingsBtn)) {
        settingsBtn.click();
      }
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => collectSteps());
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [open, pageKey, uid, collectSteps]);

  const activeStep = steps[stepIdx] ?? null;

  const measureActiveRect = useCallback(() => {
    if (!open || !activeStep) {
      setTargetRect(null);
      return;
    }
    if (!document.contains(activeStep.element)) {
      collectSteps();
      return;
    }
    const r = activeStep.element.getBoundingClientRect();
    setTargetRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }, [open, activeStep, collectSteps]);

  useEffect(() => {
    if (!open || !activeStep) return;
    activeStep.element.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'smooth',
    });
    measureActiveRect();
    const settle1 = window.setTimeout(measureActiveRect, 120);
    const settle2 = window.setTimeout(measureActiveRect, 320);

    window.addEventListener('resize', measureActiveRect);
    window.addEventListener('scroll', measureActiveRect, true);
    return () => {
      window.clearTimeout(settle1);
      window.clearTimeout(settle2);
      window.removeEventListener('resize', measureActiveRect);
      window.removeEventListener('scroll', measureActiveRect, true);
    };
  }, [open, activeStep, measureActiveRect]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const h = cardRef.current.getBoundingClientRect().height;
    if (h > 0) setCardHeight(h);
  }, [open, stepIdx, steps.length, dontShowAgain]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(dontShowAgain);
      } else if (e.key === 'ArrowRight' && stepIdx < steps.length - 1) {
        setStepIdx((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, dontShowAgain, onClose, stepIdx, steps.length]);

  if (!open || !activeStep || !targetRect) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 6;
  const spotTop = Math.max(4, targetRect.top - pad);
  const spotLeft = Math.max(4, targetRect.left - pad);
  const spotWidth = Math.min(vw - 8, targetRect.width + pad * 2);
  const spotHeight = Math.min(vh - 8, targetRect.height + pad * 2);

  const cardWidth = Math.min(340, vw - 24);
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, targetCenterX - cardWidth / 2));

  const spaceBelow = vh - (spotTop + spotHeight) - 14;
  const spaceAbove = spotTop - 14;
  const placeBelow = spaceBelow >= cardHeight || spaceBelow >= spaceAbove;

  const rawCardTop = placeBelow ? spotTop + spotHeight + 12 : spotTop - cardHeight - 12;
  const cardTop = Math.max(12, Math.min(vh - cardHeight - 12, rawCardTop));

  const overlapsVertically =
    cardTop < spotTop + spotHeight && cardTop + cardHeight > spotTop;
  const arrowLeft = Math.max(20, Math.min(cardWidth - 20, targetCenterX - cardLeft));

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-tooltip-title"
      className="fixed inset-0 z-50"
    >
      {/* Clickable transparent scrim */}
      <div
        className="fixed inset-0"
        onClick={() => onClose(dontShowAgain)}
        aria-hidden="true"
      />

      {/* Spotlight Cutout Ring around the real button */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed rounded-2xl border-[3px] border-[#92d034] transition-all duration-200"
        style={{
          top: spotTop,
          left: spotLeft,
          width: spotWidth,
          height: spotHeight,
          boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.62)',
        }}
      />

      {/* Pointing Tooltip Card */}
      <div
        ref={cardRef}
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
        className="ac-card fixed z-[51] !rounded-[24px] !border-[3px] !border-white !p-3.5 shadow-2xl transition-all duration-200 dark:!border-white/25"
      >
        {/* Pointing Arrow */}
        {!overlapsVertically && (
          <div
            aria-hidden="true"
            style={{ left: arrowLeft }}
            className={`absolute h-3.5 w-3.5 -translate-x-1/2 rotate-45 bg-[var(--card)] ${
              placeBelow
                ? '-top-2 border-t-[3px] border-l-[3px] border-white dark:border-white/25'
                : '-bottom-2 border-r-[3px] border-b-[3px] border-white dark:border-white/25'
            }`}
          />
        )}

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-extrabold text-[var(--gd)] dark:text-[#9ee067] tabular-nums">
              Petunjuk {stepIdx + 1} / {steps.length}
            </span>
            <h2
              id="guide-tooltip-title"
              className="mt-0.5 text-base leading-tight font-extrabold"
            >
              {activeStep.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Tutup petunjuk"
            className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full bg-black/8 text-xs font-extrabold transition hover:bg-black/15 dark:bg-white/12 dark:hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed font-bold opacity-85 sm:text-[13px]">
          {activeStep.desc}
        </p>

        <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--soft)]/80 px-2.5 py-1.5 text-[11px] font-extrabold select-none">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer accent-[#7cb518]"
          />
          <span>Jangan tampilkan otomatis lagi</span>
        </label>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {isFirst ? (
            <button
              type="button"
              onClick={() => onClose(dontShowAgain)}
              className="ac-btn ac-btn--blue !min-h-10 !rounded-2xl !px-2.5 !py-1.5 !text-xs"
            >
              Tutup
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="ac-btn ac-btn--blue !min-h-10 !rounded-2xl !px-2.5 !py-1.5 !text-xs"
            >
              ‹ Kembali
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={() => onClose(dontShowAgain)}
              className="ac-btn !min-h-10 !rounded-2xl !px-2.5 !py-1.5 !text-xs"
            >
              <AppIcon name="check" size={15} />
              <span>Selesai!</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              className="ac-btn !min-h-10 !rounded-2xl !px-2.5 !py-1.5 !text-xs"
            >
              <span>Lanjut ›</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
