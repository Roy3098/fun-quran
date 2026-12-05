import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail, User as UserIcon } from 'lucide-react';
import { getFirebaseAuthErrorMessage, requestPasswordReset } from '../lib/firebase';

export type AuthPanelMode = 'login' | 'register';

interface EmailAuthPanelProps {
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (name: string, email: string, password: string) => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
  initialMode?: AuthPanelMode;
}

export function EmailAuthPanel({
  onEmailLogin,
  onEmailRegister,
  disabled = false,
  compact = false,
  initialMode = 'login',
}: EmailAuthPanelProps) {
  const [mode, setMode] = useState<AuthPanelMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isBusy = busy || disabled;

  const switchMode = (next: AuthPanelMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === 'register' && !trimmedName) {
      setErrorMsg('Isi nama panggilan terlebih dahulu.');
      return;
    }
    if (!trimmedEmail) {
      setErrorMsg('Isi alamat email terlebih dahulu.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await onEmailRegister(trimmedName, trimmedEmail, password);
      } else {
        await onEmailLogin(trimmedEmail, password);
      }
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Masukkan email Anda terlebih dahulu untuk reset kata sandi.');
      return;
    }

    setBusy(true);
    try {
      await requestPasswordReset(trimmedEmail);
      setInfoMsg('Link reset kata sandi telah dikirim ke email Anda. Cek kotak masuk atau spam.');
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="ac-seg" role="tablist" aria-label="Pilih masuk atau daftar">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          disabled={isBusy}
          onClick={() => switchMode('login')}
          className={`ac-seg-btn ${compact ? '!py-1.5 !text-xs' : '!py-2 !text-sm'} ${
            mode === 'login' ? 'on' : ''
          }`}
        >
          Masuk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          disabled={isBusy}
          onClick={() => switchMode('register')}
          className={`ac-seg-btn ${compact ? '!py-1.5 !text-xs' : '!py-2 !text-sm'} ${
            mode === 'register' ? 'on' : ''
          }`}
        >
          Daftar Akun
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#fca5a5] bg-[#fee2e2] px-3.5 py-2 text-center text-xs font-extrabold text-[#991b1b]"
        >
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="rounded-2xl border-2 border-[#86efac] bg-[#dcfce7] px-3.5 py-2 text-center text-xs font-extrabold text-[#166534]"
        >
          {infoMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5" noValidate>
        {mode === 'register' && (
          <div className="space-y-1">
            <label htmlFor="auth-name" className="block pl-1 text-xs font-extrabold opacity-85">
              Nama Panggilan
            </label>
            <div className="relative">
              <UserIcon
                size={17}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 opacity-55"
              />
              <input
                id="auth-name"
                type="text"
                maxLength={24}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Ahmad"
                disabled={isBusy}
                className="ac-srch !py-2.5 !pr-4 !pl-10 !text-sm sm:!text-base"
              />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="auth-email" className="block pl-1 text-xs font-extrabold opacity-85">
            Email
          </label>
          <div className="relative">
            <Mail
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 opacity-55"
            />
            <input
              id="auth-email"
              type="email"
              maxLength={120}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              disabled={isBusy}
              className="ac-srch !py-2.5 !pr-4 !pl-10 !text-sm sm:!text-base"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="auth-password" className="text-xs font-extrabold opacity-85">
              Kata Sandi
            </label>
            {mode === 'login' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleForgotPassword()}
                className="cursor-pointer text-xs font-extrabold text-[var(--gd)] underline-offset-2 hover:underline dark:text-[#a8e66f]"
              >
                Lupa sandi?
              </button>
            )}
          </div>
          <div className="relative">
            <Lock
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 opacity-55"
            />
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              minLength={6}
              maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
              disabled={isBusy}
              className="ac-srch !py-2.5 !pr-11 !pl-10 !text-sm sm:!text-base"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 opacity-65 hover:opacity-100"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="ac-btn w-full !min-h-[46px] !text-base"
        >
          {busy
            ? mode === 'register'
              ? 'Membuat akun…'
              : 'Sedang masuk…'
            : mode === 'register'
              ? 'Daftar Sekarang'
              : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
