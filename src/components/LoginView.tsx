import { useState } from 'react';
import { getFirebaseAuthErrorMessage } from '../lib/firebase';
import { AppIcon } from './AppIcon';
import { DeveloperInfoCard } from './DeveloperInfoCard';
import { EmailAuthPanel } from './EmailAuthPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (name: string, email: string, password: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onContinueGuest: () => void;
}

export function LoginView({
  onEmailLogin,
  onEmailRegister,
  onGoogleLogin,
  onContinueGuest,
}: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDevInfo, setShowDevInfo] = useState(false);

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col justify-center gap-3 px-4 py-6 lg:max-w-[960px] lg:px-6">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-center lg:gap-8">
        {/* Desktop Welcome Showcase (hidden on mobile) */}
        <section className="hidden lg:col-span-5 lg:flex lg:flex-col lg:items-center lg:gap-4 lg:text-center">
          <img
            src="/assets/aistudio/file_000000004a9c8211a8a3a3315f4877a8_955f5b22.png"
            alt="Logo Fun Qur'an"
            className="h-36 w-36 rounded-[32px] border-[3px] border-white/85 object-cover shadow-[0_8px_0_rgba(0,0,0,0.12)]"
          />
          <div>
            <h1 className="ac-brand !text-[44px]">Fun Qur’an</h1>
            <p className="mt-2 text-balance text-lg leading-snug font-extrabold">
              Belajar &amp; Menghafal Al-Qur’an Jadi Lebih Seru
            </p>
          </div>

          <div className="ac-card w-full space-y-2.5 !p-4 text-left text-xs font-extrabold">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#d9f5d0] dark:bg-[#1d4428]/60">
                <AppIcon name="pad" size={20} />
              </span>
              <span>Susun kata Arab Mushaf Madinah &amp; arti per kata</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#d6ecff] dark:bg-[#1e3a5f]/60">
                <AppIcon name="book" size={20} />
              </span>
              <span>Hifdz 30 Juz lengkap dengan murottal berulang &amp; tafsir</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#fff0b3] dark:bg-[#574914]/60">
                <AppIcon name="trophy" size={20} />
              </span>
              <span>Mini Game interaktif, lencana &amp; kompetisi bersama teman</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowDevInfo((v) => !v)}
            className="ac-pill cursor-pointer !px-4 !py-1.5 !text-xs"
          >
            <AppIcon name="mosque" size={14} />
            <span>{showDevInfo ? 'Tutup Info Pengembang' : 'Info Pengembang & Sumber Data'}</span>
          </button>
        </section>

        {/* Main Hero & Login/Register Card */}
        <div className="space-y-3 lg:col-span-7">
          <section className="ac-card space-y-4 !rounded-[30px] !p-5 sm:!p-6">
            <div className="flex flex-col items-center text-center lg:hidden">
              <div className="mb-2">
                <img
                  src="/assets/aistudio/file_000000004a9c8211a8a3a3315f4877a8_955f5b22.png"
                  alt="Logo Fun Qur'an"
                  className="h-28 w-28 rounded-[26px] border-2 border-white/85 object-cover shadow-[0_6px_0_rgba(0,0,0,0.12)]"
                />
              </div>
              <h1 className="ac-brand text-[34px]">Fun Qur’an</h1>
              <p className="mt-1.5 text-balance text-base leading-snug font-extrabold sm:text-lg">
                Belajar &amp; Menghafal Al-Qur’an Jadi Lebih Seru
              </p>
            </div>

            <div className="hidden text-center lg:block">
              <h2 className="text-xl font-extrabold">Masuk atau Daftar Akun</h2>
              <p className="text-xs font-bold opacity-75">
                Simpan progres hafalan, bintang, dan papan skor teman di cloud
              </p>
            </div>

            {/* Simple Email/Password Login & Register */}
            <EmailAuthPanel
              onEmailLogin={onEmailLogin}
              onEmailRegister={onEmailRegister}
              disabled={loading}
            />

            <div className="flex items-center gap-3">
              <span className="h-[2px] flex-1 rounded-full bg-black/10 dark:bg-white/15" />
              <span className="text-xs font-extrabold uppercase opacity-60">atau</span>
              <span className="h-[2px] flex-1 rounded-full bg-black/10 dark:bg-white/15" />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-[#fca5a5] bg-[#fee2e2] px-3.5 py-2 text-center text-xs font-extrabold text-[#991b1b]"
              >
                {errorMsg}
              </div>
            )}

            {/* Google & Guest Actions */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleClick()}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[22px] border-2 border-[#dbe4ee] bg-white px-4 py-2 text-sm font-extrabold text-[#1e293b] shadow-[0_5px_0_#cbd5e1] transition hover:brightness-98 active:translate-y-1 active:shadow-[0_1px_0_#cbd5e1] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{loading ? 'Menghubungkan akun…' : 'Masuk dengan Google'}</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={onContinueGuest}
                className="ac-btn ac-btn--blue w-full !min-h-[44px] !text-sm"
              >
                <AppIcon name="play" size={16} />
                <span>Mulai Tanpa Login (Simpan Lokal)</span>
              </button>

              <PWAInstallButton />
            </div>
          </section>

          {/* Collapsible Developer Info Toggle on Mobile */}
          <div className="flex flex-wrap items-center justify-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setShowDevInfo((v) => !v)}
              className="ac-pill cursor-pointer !px-4 !py-1.5 !text-xs"
            >
              <AppIcon name="mosque" size={14} />
              <span>{showDevInfo ? 'Tutup Info Pengembang' : 'Info Pengembang & Sumber Data'}</span>
            </button>
          </div>
        </div>
      </div>

      {showDevInfo && <DeveloperInfoCard />}
    </div>
  );
}
