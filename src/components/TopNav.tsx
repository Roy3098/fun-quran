import { HelpCircle } from 'lucide-react';
import { formatIdNumber } from '../lib/progress';
import type { NavTab } from '../types/quran';
import { AppIcon, type IconName } from './AppIcon';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  coins: number;
  soundOn: boolean;
  onToggleSound: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenGuide?: () => void;
  hideBottomNav?: boolean;
  hideTopBar?: boolean;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: IconName }> = [
  { id: 'dash', label: 'Beranda', icon: 'home' },
  { id: 'fun', label: 'Fun Quran', icon: 'pad' },
  { id: 'hifdz', label: 'Hifdz', icon: 'book' },
  { id: 'game', label: 'Mini Game', icon: 'dice' },
  { id: 'prof', label: 'Profil', icon: 'user' },
];

export function TopNav({
  activeTab,
  onSelectTab,
  coins,
  soundOn,
  onToggleSound,
  theme,
  onToggleTheme,
  onOpenGuide,
  hideBottomNav = false,
  hideTopBar = false,
}: TopNavProps) {
  return (
    <>
      {!hideTopBar && (
        <header className="sticky top-[max(0.35rem,env(safe-area-inset-top))] z-30 flex items-center justify-between gap-1.5 rounded-[22px] border-2 border-white/80 bg-[var(--card)]/92 px-2.5 py-1.5 shadow-[0_5px_0_rgba(0,0,0,0.06),var(--sh)] backdrop-blur-md sm:gap-2 sm:px-3.5 sm:py-2 lg:gap-2.5 lg:rounded-[24px] xl:gap-4 xl:px-4 dark:border-white/15">
          <button
            type="button"
            onClick={() => onSelectTab('dash')}
            className="flex min-w-0 shrink-0 cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 sm:gap-2"
          >
            <img
              src="/assets/aistudio/file_000000004a9c8211a8a3a3315f4877a8_955f5b22.png"
              alt="Logo Fun Qur'an"
              className="h-8 w-8 rounded-xl border border-white/80 object-cover shadow-xs sm:h-9 sm:w-9"
            />
            <span className="ac-brand !text-[clamp(19px,5vw,26px)] lg:!text-[21px] xl:!text-[25px]">
              Fun Qur’an
            </span>
          </button>

          {/* Desktop inline navigation (hidden on mobile) */}
          <nav
            aria-label="Navigasi desktop"
            className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`dt-${item.id}`}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 py-1.5 text-[13px] font-extrabold transition xl:px-3.5 xl:py-2 xl:text-sm ${
                    isActive
                      ? 'bg-gradient-to-b from-[#e9f8d3] to-[#cdeea6] text-[var(--gd)] shadow-[inset_0_0_0_2px_rgba(124,181,24,0.45)] dark:from-[#2d4f2e] dark:to-[#243f29] dark:text-[#b9f39a]'
                      : 'text-[var(--ink)]/75 hover:bg-[var(--soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  <AppIcon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <PWAInstallButton compact />

            <span
              data-tour="nav-coins"
              className="ac-pill !px-2 !py-1 !text-xs sm:!px-3 sm:!text-sm tabular-nums"
              title="Total koin"
            >
              <AppIcon name="coin" size={15} />
              <span>{formatIdNumber(coins)}</span>
            </span>

            <button
              type="button"
              data-tour="nav-theme"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
              className="ac-sq !h-9 !w-9 sm:!h-10 sm:!w-10"
            >
              <AppIcon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>

            <button
              type="button"
              data-tour="nav-sound"
              onClick={onToggleSound}
              aria-label={soundOn ? 'Matikan suara' : 'Nyalakan suara'}
              className="ac-sq !h-9 !w-9 sm:!h-10 sm:!w-10"
            >
              <AppIcon name={soundOn ? 'spk' : 'mute'} size={18} />
            </button>

            {onOpenGuide && (
              <button
                type="button"
                data-tour="nav-help"
                onClick={onOpenGuide}
                aria-label="Petunjuk penggunaan"
                title="Petunjuk tombol halaman ini"
                className="ac-sq !h-9 !w-9 sm:!h-10 sm:!w-10"
              >
                <HelpCircle size={19} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </header>
      )}

      {!hideBottomNav && (
        <nav aria-label="Menu utama" className="ac-nav lg:hidden">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`ac-nav-btn min-h-[48px] ${isActive ? 'on' : ''}`}
              >
                <span className="ic" aria-hidden="true">
                  <AppIcon name={item.icon} size={21} />
                </span>
                <span className="whitespace-nowrap text-[11.5px] leading-tight sm:text-[13px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
