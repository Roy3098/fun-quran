import { useEffect, useState } from 'react';
import { Download, Monitor, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppIcon } from './AppIcon';

interface PWAInstallButtonProps {
  compact?: boolean;
}

type GuidePlatform = 'android' | 'ios' | 'desktop';

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbeddedFrame, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [guideTab, setGuideTab] = useState<GuidePlatform>('android');

  useEffect(() => {
    if (isIOS) setGuideTab('ios');
    else if (isAndroid) setGuideTab('android');
    else setGuideTab('desktop');
  }, [isIOS, isAndroid]);

  if (isInstalled) {
    return null;
  }

  const handlePrimaryAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => void handlePrimaryAction()}
          aria-label={isInstallable ? 'Pasang aplikasi Fun Qur’an' : 'Cara memasang aplikasi (PWA)'}
          title={isInstallable ? 'Pasang aplikasi Fun Qur’an' : 'Cara memasang aplikasi (PWA)'}
          className="ac-sq !h-9 !w-9 shrink-0 cursor-pointer !border-[#92d034] !bg-[#7cb518] !text-white hover:brightness-105 sm:!h-10 sm:!w-auto sm:!rounded-full sm:!px-3 sm:!text-xs"
        >
          <Download size={16} strokeWidth={2.5} />
          <span className="hidden whitespace-nowrap font-extrabold sm:ml-1.5 sm:inline">
            {isInstallable ? 'Pasang' : 'Pasang App'}
          </span>
        </button>
      ) : (
        <div className="ac-card space-y-2.5 !p-3.5">
          <div className="flex items-start gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#e9f8d3] text-[var(--gd)] dark:bg-[#2d4f2e] dark:text-[#b9f39a]">
              <Download size={20} strokeWidth={2.5} />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm leading-tight font-extrabold sm:text-base">
                Pasang Aplikasi (PWA)
              </b>
              <p className="mt-0.5 text-xs leading-snug font-bold opacity-80">
                Bisa dipasang di layar utama HP atau komputer &amp; dibuka tanpa internet.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isInstallable ? (
              <>
                <button
                  type="button"
                  onClick={() => void install()}
                  className="ac-btn flex-1 !min-h-10 !text-sm"
                >
                  <AppIcon name="rocket" size={17} />
                  <span>Pasang Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(true)}
                  className="ac-btn ac-btn--blue !min-h-10 !px-3.5 !text-xs sm:!text-sm"
                >
                  <span>Cara Pasang</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowGuideModal(true)}
                className="ac-btn ac-btn--blue w-full !min-h-10 !text-sm"
              >
                <Download size={17} strokeWidth={2.5} />
                <span>Lihat Cara Memasang Aplikasi</span>
              </button>
            )}
          </div>
        </div>
      )}

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="ac-card w-[min(430px,100%)] max-h-[90dvh] overflow-y-auto !rounded-[28px] !border-[3px] !border-white !p-5 dark:!border-white/20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Ikon Fun Qur'an"
                  className="h-11 w-11 shrink-0 rounded-2xl border-2 border-[#e8d9a8] object-cover"
                />
                <div>
                  <h3 id="pwa-guide-title" className="text-lg leading-tight font-extrabold">
                    Cara Memasang Fun Qur’an
                  </h3>
                  <p className="text-xs font-bold opacity-75">
                    Aplikasi Web Progresif (PWA) — Gratis &amp; Ringan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Tutup panduan pasang"
                className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-black/8 text-sm font-extrabold hover:bg-black/15 dark:bg-white/12 dark:hover:bg-white/20"
              >
                <X size={16} />
              </button>
            </div>

            {isEmbeddedFrame && (
              <div className="mt-3 rounded-2xl border border-[#fcd34d] bg-[#fef3c7] px-3 py-2 text-xs leading-relaxed font-bold text-[#92400e] dark:border-[#b45309] dark:bg-[#78350f]/35 dark:text-[#fde68a]">
                Saat membuka lewat pratinjau tersemat, tombol instal otomatis browser bisa tertunda.
                Buka tautan aplikasi langsung di tab browser utama (Chrome/Safari) untuk memasang.
              </div>
            )}

            {/* Platform Tabs */}
            <div className="ac-seg mt-3 !p-1">
              <button
                type="button"
                onClick={() => setGuideTab('android')}
                className={`ac-seg-btn !py-1.5 !text-xs ${guideTab === 'android' ? 'on' : ''}`}
              >
                <Smartphone size={14} />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('ios')}
                className={`ac-seg-btn !py-1.5 !text-xs ${guideTab === 'ios' ? 'on' : ''}`}
              >
                <Share size={14} />
                <span>iPhone / iPad</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('desktop')}
                className={`ac-seg-btn !py-1.5 !text-xs ${guideTab === 'desktop' ? 'on' : ''}`}
              >
                <Monitor size={14} />
                <span>Laptop / PC</span>
              </button>
            </div>

            <div className="mt-3 rounded-2xl bg-[var(--soft)] p-3.5 text-sm leading-relaxed font-bold">
              {guideTab === 'android' && (
                <ol className="list-decimal space-y-2 pl-4">
                  <li>
                    Buka Fun Qur’an menggunakan browser <strong>Google Chrome</strong> atau{' '}
                    <strong>Microsoft Edge</strong>.
                  </li>
                  <li>
                    Ketuk ikon menu titik tiga <strong>(⋮)</strong> di pojok kanan atas layar.
                  </li>
                  <li>
                    Pilih <strong>Tambahkan ke layar utama</strong> atau{' '}
                    <strong>Instal aplikasi</strong>.
                  </li>
                  <li>
                    Ketuk <strong>Instal / Pasang</strong>, lalu ikon Fun Qur’an akan muncul di
                    layar beranda HP seperti aplikasi biasa.
                  </li>
                </ol>
              )}

              {guideTab === 'ios' && (
                <ol className="list-decimal space-y-2 pl-4">
                  <li>
                    Pastikan membuka Fun Qur’an langsung menggunakan browser <strong>Safari</strong>.
                  </li>
                  <li>
                    Ketuk ikon <strong>Bagikan (Share)</strong> berbentuk kotak dengan panah ke atas
                    di bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu ketuk{' '}
                    <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                  <li>
                    Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas untuk menyelesaikannya.
                  </li>
                </ol>
              )}

              {guideTab === 'desktop' && (
                <ol className="list-decimal space-y-2 pl-4">
                  <li>
                    Buka Fun Qur’an di browser <strong>Google Chrome</strong> atau{' '}
                    <strong>Microsoft Edge</strong>.
                  </li>
                  <li>
                    Klik ikon <strong>Instal (ikon layar dengan panah)</strong> di ujung kanan bilah
                    alamat, atau buka menu <strong>⋮ → Simpan dan bagikan / Aplikasi → Instal Fun Qur’an</strong>.
                  </li>
                  <li>
                    Aplikasi akan terbuka dalam jendela mandiri dan dapat diakses dari desktop atau
                    Start Menu / Dock.
                  </li>
                </ol>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-xs font-extrabold text-[#166534] dark:border-[#166534]/50 dark:bg-[#14532d]/35 dark:text-[#bbf7d0]">
              <WifiOff size={15} className="shrink-0" />
              <span>
                Mendukung mode offline: Mushaf 30 Juz, susun ayat, &amp; terjemah tetap bisa
                dibuka tanpa koneksi internet.
              </span>
            </div>

            <div className="mt-4 flex gap-2">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => {
                    void install().then((ok) => {
                      if (ok) setShowGuideModal(false);
                    });
                  }}
                  className="ac-btn flex-1 !min-h-11 !text-sm"
                >
                  <AppIcon name="rocket" size={17} />
                  <span>Pasang Sekarang</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className={`ac-btn ac-btn--blue !min-h-11 !text-sm ${isInstallable ? 'px-5' : 'w-full'}`}
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
