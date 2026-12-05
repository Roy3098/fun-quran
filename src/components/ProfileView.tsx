import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import { Camera, Sparkles, Trash2 } from 'lucide-react';
import {
  AVATAR_CHARACTERS,
  compressProfileImage,
  saveUserAvatarPhoto,
  useAvatarPhoto,
} from '../lib/avatars';
import { getFirebaseAuthErrorMessage } from '../lib/firebase';
import type { PublicProfile } from '../lib/friends';
import type { MushafIndex } from '../lib/mushaf';
import {
  BADGE_DEFS,
  BOT_COLORS,
  BOT_HATS,
  dateStr,
  formatIdNumber,
  getCurrentStreak,
  getJuzProgress,
} from '../lib/progress';
import type { PlayerState } from '../types/quran';
import { AppIcon, type IconName } from './AppIcon';
import { BotAvatar } from './BotAvatar';
import { DeveloperInfoCard } from './DeveloperInfoCard';
import { EmailAuthPanel } from './EmailAuthPanel';
import { FriendsCompetitionSection } from './FriendsCompetitionSection';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  index: MushafIndex;
  player: PlayerState;
  authUser: User | null;
  isSyncingCloud?: boolean;
  initialAddCode?: string | null;
  onClearInitialAddCode?: () => void;
  onChallengeFriend?: (friend: PublicProfile) => void;
  onOpenDuelRoom?: (roomCode: string) => void;
  onOpenDuelLobby?: () => void;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (name: string, email: string, password: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onLoginGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onResetAll: () => void;
  onOpenGuide?: () => void;
  subTab?: 'p' | 'f' | 's' | 'a';
  onSelectSubTab?: (tab: 'p' | 'f' | 's' | 'a') => void;
}

export function ProfileView({
  index,
  player,
  authUser,
  isSyncingCloud = false,
  initialAddCode,
  onClearInitialAddCode,
  onChallengeFriend,
  onOpenDuelRoom,
  onOpenDuelLobby,
  onEmailLogin,
  onEmailRegister,
  onResendVerification,
  onRefreshVerification,
  onLoginGoogle,
  onLogout,
  onUpdateProgress,
  onResetAll,
  onOpenGuide,
  subTab: controlledSubTab,
  onSelectSubTab,
}: ProfileViewProps) {
  const [localSubTab, setLocalSubTab] = useState<'p' | 'f' | 's' | 'a'>(() =>
    initialAddCode ? 'f' : 'p',
  );
  const subTab = controlledSubTab !== undefined ? controlledSubTab : localSubTab;
  const setSubTab = useCallback(
    (tab: 'p' | 'f' | 's' | 'a') => {
      setLocalSubTab(tab);
      onSelectSubTab?.(tab);
    },
    [onSelectSubTab],
  );
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const activeAvatarUid = authUser?.uid ?? 'guest';
  const activeProfilePhoto = useAvatarPhoto(activeAvatarUid);

  useEffect(() => {
    if (initialAddCode && subTab !== 'f') {
      setSubTab('f');
    }
  }, [initialAddCode, subTab, setSubTab]);

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setPhotoFeedback(null);
    try {
      const compressed = await compressProfileImage(file);
      await saveUserAvatarPhoto(authUser, compressed);
      setPhotoFeedback({ type: 'ok', text: 'Foto profil berhasil dipasang!' });
    } catch (err) {
      setPhotoFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses foto profil.',
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleUseGooglePhoto = async () => {
    if (!authUser?.photoURL) return;
    setPhotoBusy(true);
    setPhotoFeedback(null);
    try {
      await saveUserAvatarPhoto(authUser, authUser.photoURL);
      setPhotoFeedback({ type: 'ok', text: 'Foto akun Google berhasil dipasang!' });
    } catch {
      setPhotoFeedback({ type: 'err', text: 'Gagal menyimpan foto profil Google.' });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoBusy(true);
    setPhotoFeedback(null);
    try {
      await saveUserAvatarPhoto(authUser, '');
      setPhotoFeedback({ type: 'ok', text: 'Foto profil dihapus, kembali memakai avatar karakter.' });
    } catch {
      setPhotoFeedback({ type: 'err', text: 'Gagal menghapus foto profil.' });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRandomizeAvatar = () => {
    const nextChar = Math.floor(Math.random() * AVATAR_CHARACTERS.length);
    const nextBot = Math.floor(Math.random() * BOT_COLORS.length);
    const nextHat = Math.floor(Math.random() * BOT_HATS.length);
    onUpdateProgress((prev) => ({ ...prev, char: nextChar, bot: nextBot, hat: nextHat }));
  };

  const handleLoginClick = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      await onLoginGoogle();
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogoutClick = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      await onLogout();
    } catch {
      setAuthError('Gagal keluar dari akun.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendClick = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      await onResendVerification();
      setAuthInfo('Email verifikasi telah dikirim ulang. Cek kotak masuk atau folder spam.');
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshVerificationClick = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      await onRefreshVerification();
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const days = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(Date.now() - (6 - i) * 864e5);
    const key = dateStr(t);
    const label = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][t.getDay()];
    return { key, label, val: player.days[key] ?? 0 };
  });
  const maxDayVal = Math.max(1, ...days.map((d) => d.val));
  const accuracy =
    player.ok + player.bad > 0 ? Math.round((player.ok / (player.ok + player.bad)) * 100) : 0;
  const minutes = Math.round(player.ms / 60000);
  const unlockedCount = Object.keys(player.ach).length;

  const statItems: Array<[IconName, string, string, string]> = [
    ['bookg', `${player.jd}/30`, 'Juz selesai', '#ffe3c2'],
    ['moon', `${player.sd}/114`, 'Surat selesai', '#fff0b3'],
    ['note', formatIdNumber(player.ok), 'Kata benar', '#d6ecff'],
    ['target', `${accuracy}%`, 'Akurasi', '#d9f5d0'],
    ['fire', `x${player.bc}`, 'Combo terbaik', '#ffe3c2'],
    ['cal', `${getCurrentStreak(player)} hari`, 'Berturut-turut', '#fff0b3'],
    ['timer', minutes >= 60 ? `${(minutes / 60).toFixed(1)} jam` : `${minutes} mnt`, 'Waktu main', '#d6ecff'],
    ['star', formatIdNumber(player.stars), 'Total bintang', '#d9f5d0'],
    ['shoot', String(player.p3), 'Hal. 3 bintang', '#ffe3c2'],
    ['medal', `${unlockedCount}/${BADGE_DEFS.length}`, 'Lencana', '#fff0b3'],
    ['check', `${player.hd}/${index.allIds.length}`, 'Level hafal', '#d6ecff'],
    ['repeat', String(player.hr), 'Muraja’ah', '#d9f5d0'],
  ];

  return (
    <div className="space-y-3">
      <div
        data-tour="prof-subtabs"
        className="ac-seg sticky top-[58px] z-20 sm:top-[64px] lg:top-[74px]"
      >
        {[
          { id: 'p' as const, label: 'Profil', icon: 'user' as const },
          { id: 'f' as const, label: 'Kompetisi', icon: 'trophy' as const },
          { id: 's' as const, label: 'Statistik', icon: 'chart' as const },
          { id: 'a' as const, label: 'Lencana', icon: 'medal' as const },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`ac-seg-btn min-h-[42px] flex-col gap-0.5 !px-1 !py-1.5 !text-xs sm:flex-row sm:gap-1.5 sm:!text-sm ${
              subTab === tab.id ? 'on' : ''
            }`}
          >
            <AppIcon name={tab.icon} size={16} />
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* PROFIL */}
      {subTab === 'p' && (
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
          <div className="contents lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-3">
          {/* Firebase Account & Cloud Sync Card */}
          <section className="ac-card order-1 space-y-2.5 lg:order-none">
            {authUser ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {activeProfilePhoto || authUser.photoURL ? (
                      <img
                        src={activeProfilePhoto || authUser.photoURL || ''}
                        alt={authUser.displayName ?? 'Foto profil'}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 shrink-0 rounded-full border-2 border-[var(--g)] object-cover"
                      />
                    ) : (
                      <BotAvatar
                        charIndex={player.char}
                        colorIndex={player.bot}
                        hatIndex={player.hat}
                        size={44}
                      />
                    )}
                    <div className="min-w-0">
                      <b className="block truncate text-sm font-extrabold sm:text-base">
                        {player.name || authUser.displayName || 'Pengguna Fun Qur’an'}
                      </b>
                      <small className="block truncate text-xs font-bold opacity-75">
                        {authUser.email}
                      </small>
                      {authUser.emailVerified ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[11px] font-extrabold text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]">
                          <AppIcon name="shield" size={12} />
                          <span>
                            {isSyncingCloud ? 'Menyinkronkan…' : 'Tersinkron Firebase Cloud'}
                          </span>
                        </span>
                      ) : (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[#fef3c7] px-2 py-0.5 text-[11px] font-extrabold text-[#92400e] dark:bg-[#78350f]/60 dark:text-[#fde68a]">
                          <AppIcon name="shield" size={12} />
                          <span>Belum verifikasi email (Lokal)</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleLogoutClick()}
                    className="ac-btn ac-btn--red shrink-0 !min-h-10 !rounded-2xl !px-3.5 !py-1.5 !text-xs sm:!text-sm"
                  >
                    {authBusy ? '…' : 'Keluar'}
                  </button>
                </div>

                {!authUser.emailVerified && (
                  <div className="space-y-2 rounded-2xl bg-[var(--soft)] p-3 text-xs font-bold">
                    <p className="leading-snug opacity-85">
                      Verifikasi email Anda agar progres hafalan, bintang, dan koin tersinkron ke cloud di semua perangkat.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleResendClick()}
                        className="ac-btn ac-btn--blue !min-h-9 !rounded-xl !px-2.5 !py-1.5 !text-xs"
                      >
                        Kirim Ulang Email
                      </button>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleRefreshVerificationClick()}
                        className="ac-btn !min-h-9 !rounded-xl !px-2.5 !py-1.5 !text-xs"
                      >
                        Sudah Verifikasi
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--soft)]">
                    <AppIcon name="shield" size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="block text-sm font-extrabold">Mode Lokal (Belum Login)</b>
                    <small className="block text-xs font-bold opacity-75">
                      Masuk atau daftar akun agar progres hafalan, bintang &amp; koin tersimpan di cloud.
                    </small>
                  </div>
                </div>

                {showEmailForm ? (
                  <div className="space-y-2 rounded-2xl bg-[var(--soft)] p-3">
                    <EmailAuthPanel
                      onEmailLogin={onEmailLogin}
                      onEmailRegister={onEmailRegister}
                      disabled={authBusy}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmailForm(false)}
                      className="w-full cursor-pointer py-1 text-center text-xs font-extrabold opacity-70 hover:opacity-100"
                    >
                      Tutup form email
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => setShowEmailForm(true)}
                    className="ac-btn w-full !min-h-[44px] !text-sm"
                  >
                    <AppIcon name="user" size={17} />
                    <span>Masuk / Daftar dengan Email</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleLoginClick()}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-[#dbe4ee] bg-white px-4 py-2 text-sm font-extrabold text-[#1e293b] shadow-[0_4px_0_#cbd5e1] transition active:translate-y-0.5 disabled:opacity-60"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>{authBusy ? 'Menghubungkan…' : 'Masuk & Sinkron dengan Google'}</span>
                </button>
              </div>
            )}

            {authInfo && (
              <p
                role="status"
                className="rounded-xl bg-[#dcfce7] px-3 py-1.5 text-center text-xs font-extrabold text-[#166534]"
              >
                {authInfo}
              </p>
            )}

            {authError && (
              <p
                role="alert"
                className="rounded-xl bg-[#fee2e2] px-3 py-1.5 text-center text-xs font-extrabold text-[#991b1b]"
              >
                {authError}
              </p>
            )}
          </section>
          </div>

          <div className="contents lg:order-none lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-3">
          <section data-tour="prof-avatar" className="ac-card order-2 space-y-3.5 lg:order-none">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <BotAvatar
                  charIndex={player.char}
                  colorIndex={player.bot}
                  hatIndex={player.hat}
                  uid={activeAvatarUid}
                  size={84}
                />
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="player-name" className="block font-extrabold">
                  Siapa namamu?
                </label>
                <input
                  id="player-name"
                  maxLength={14}
                  value={player.name}
                  onChange={(e) =>
                    onUpdateProgress((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Tulis namamu"
                  className="ac-srch mt-1 !text-[18px] sm:!text-[20px]"
                />
              </div>
            </div>

            {/* Profile Photo Upload & Google Photo Bar */}
            <div className="space-y-2 rounded-2xl bg-[var(--soft)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-sm font-extrabold">Foto Profil (Opsional)</b>
                <button
                  type="button"
                  onClick={handleRandomizeAvatar}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--card)] px-2.5 py-1 text-xs font-extrabold text-[var(--gd)] shadow-2xs transition hover:opacity-90 dark:text-[#9ee067]"
                >
                  <Sparkles size={13} />
                  <span>Acak Avatar</span>
                </button>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoFileChange(e)}
                className="hidden"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => photoInputRef.current?.click()}
                  className="ac-btn ac-btn--blue !min-h-9 !rounded-xl !px-3 !py-1.5 !text-xs sm:!text-sm"
                >
                  <Camera size={15} />
                  <span>{photoBusy ? 'Memproses…' : activeProfilePhoto ? 'Ganti Foto' : 'Unggah Foto'}</span>
                </button>

                {authUser?.photoURL && activeProfilePhoto !== authUser.photoURL && (
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => void handleUseGooglePhoto()}
                    className="ac-btn !min-h-9 !rounded-xl !px-3 !py-1.5 !text-xs sm:!text-sm"
                  >
                    <span>Pakai Foto Google</span>
                  </button>
                )}

                {activeProfilePhoto && (
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => void handleRemovePhoto()}
                    className="ac-btn ac-btn--red !min-h-9 !rounded-xl !px-3 !py-1.5 !text-xs sm:!text-sm"
                  >
                    <Trash2 size={14} />
                    <span>Hapus Foto</span>
                  </button>
                )}
              </div>

              {activeProfilePhoto && (
                <p className="text-xs font-bold opacity-80">
                  Foto profil sedang dipakai di beranda, daftar teman, dan duel. Hapus foto jika ingin menampilkan avatar karakter di bawah.
                </p>
              )}

              {photoFeedback && (
                <p
                  role={photoFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                    photoFeedback.type === 'ok'
                      ? 'bg-[#dcfce7] text-[#166534]'
                      : 'bg-[#fee2e2] text-[#991b1b]'
                  }`}
                >
                  {photoFeedback.text}
                </p>
              )}
            </div>

            {/* 10 Character Styles */}
            <div>
              <p className="mb-1.5 font-extrabold">Pilih Karakter ({AVATAR_CHARACTERS.length})</p>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {AVATAR_CHARACTERS.map((charDef) => (
                  <button
                    key={charDef.id}
                    type="button"
                    aria-pressed={player.char === charDef.id}
                    onClick={() =>
                      onUpdateProgress((prev) => ({ ...prev, char: charDef.id }))
                    }
                    className="grid cursor-pointer justify-items-center rounded-2xl border-[3px] bg-[var(--soft)] p-1.5 text-[var(--ink)] transition-colors"
                    style={{ borderColor: player.char === charDef.id ? 'var(--g)' : 'transparent' }}
                  >
                    <BotAvatar
                      charIndex={charDef.id}
                      colorIndex={player.bot}
                      hatIndex={player.hat}
                      size={40}
                    />
                    <small className="mt-0.5 line-clamp-1 text-[10px] font-bold sm:text-[11px]">
                      {charDef.label}
                    </small>
                  </button>
                ))}
              </div>
            </div>

            {/* 16 Color Swatches */}
            <div>
              <p className="mb-1.5 font-extrabold">Warna Avatar ({BOT_COLORS.length})</p>
              <div className="flex flex-wrap gap-2">
                {BOT_COLORS.map((color, idx) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Warna ${idx + 1}`}
                    aria-pressed={player.bot === idx}
                    onClick={() => onUpdateProgress((prev) => ({ ...prev, bot: idx }))}
                    className={`h-[34px] w-[34px] cursor-pointer rounded-full border-[3px] border-white transition-transform ${
                      player.bot === idx ? 'scale-110 outline-[3px] outline-[var(--g)]' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* 12 Hats & Accessories */}
            <div>
              <p className="mb-1.5 font-extrabold">Topi &amp; Aksesori ({BOT_HATS.length})</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {BOT_HATS.map((hatLabel, idx) => (
                  <button
                    key={hatLabel}
                    type="button"
                    aria-pressed={player.hat === idx}
                    onClick={() => onUpdateProgress((prev) => ({ ...prev, hat: idx }))}
                    className="grid cursor-pointer justify-items-center rounded-2xl border-[3px] bg-[var(--soft)] p-1.5 text-[var(--ink)] transition-colors"
                    style={{ borderColor: player.hat === idx ? 'var(--g)' : 'transparent' }}
                  >
                    <BotAvatar
                      charIndex={player.char}
                      colorIndex={player.bot}
                      hatIndex={idx}
                      size={42}
                    />
                    <small className="text-[11px] font-bold">{hatLabel}</small>
                  </button>
                ))}
              </div>
            </div>
          </section>
          </div>

          <div className="contents lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:flex lg:flex-col lg:gap-3">
          <div data-tour="prof-settings" className="order-3 grid grid-cols-2 gap-2.5 lg:order-none">
            <div className="ac-card flex items-center justify-between gap-2 !p-3">
              <b className="text-sm font-extrabold">Suara</b>
              <button
                type="button"
                onClick={() => onUpdateProgress((prev) => ({ ...prev, snd: prev.snd ? 0 : 1 }))}
                aria-label="Suara"
                className="ac-sq !h-10 !w-10"
              >
                <AppIcon name={player.snd ? 'spk' : 'mute'} size={20} />
              </button>
            </div>

            <div className="ac-card flex items-center justify-between gap-2 !p-3">
              <b className="text-sm font-extrabold">Tema</b>
              <button
                type="button"
                onClick={() =>
                  onUpdateProgress((prev) => ({
                    ...prev,
                    theme: prev.theme === 'dark' ? 'light' : 'dark',
                  }))
                }
                aria-label="Ubah tema"
                className="ac-sq !h-10 !w-10"
              >
                <AppIcon name={player.theme === 'dark' ? 'sun' : 'moon'} size={20} />
              </button>
            </div>
          </div>

          <div className="order-4 lg:order-none">
            <PWAInstallButton />
          </div>

          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="ac-btn ac-btn--blue order-5 w-full !text-base lg:order-none"
            >
              <AppIcon name="bulb" size={18} />
              <span>Buka Petunjuk Penggunaan</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="ac-btn ac-btn--red order-6 w-full !text-base lg:order-none"
          >
            Reset semua progres
          </button>
          </div>

          <div className="order-7 lg:order-none lg:col-span-12 lg:row-start-3">
            <DeveloperInfoCard />
          </div>
        </div>
      )}

      {/* PERTEMANAN & KOMPETISI */}
      {subTab === 'f' && (
        <FriendsCompetitionSection
          authUser={authUser}
          player={player}
          initialAddCode={initialAddCode}
          onClearInitialAddCode={onClearInitialAddCode}
          onGoToAccountTab={() => setSubTab('p')}
          onChallengeFriend={onChallengeFriend}
          onOpenDuelRoom={onOpenDuelRoom}
          onOpenDuelLobby={onOpenDuelLobby}
        />
      )}

      {/* STATISTIK */}
      {subTab === 's' && (
        <div className="space-y-3">
          <div className="ac-card">
            <b className="block font-extrabold tabular-nums">
              Level selesai: {player.pd} / {index.allIds.length}
            </b>
            <div className="ac-bar mt-1.5">
              <i style={{ width: `${(player.pd / Math.max(1, index.allIds.length)) * 100}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
            {statItems.map(([ic, val, label, bg]) => (
              <div key={label} className="ac-card grid justify-items-center gap-0.5 !p-3">
                <span
                  className="grid h-12 w-12 place-items-center rounded-2xl"
                  style={{ background: bg }}
                >
                  <AppIcon name={ic} size={28} />
                </span>
                <b className="text-2xl font-extrabold tabular-nums">{val}</b>
                <small className="font-bold opacity-80">{label}</small>
              </div>
            ))}
          </div>

          <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
            <div className="ac-card">
              <b className="font-extrabold">Kata per hari (7 hari)</b>
              <div className="mt-2 flex h-[140px] items-end gap-1.5">
                {days.map((d) => (
                  <div
                    key={d.key}
                    className="flex h-full flex-1 flex-col items-center justify-end text-center"
                  >
                    <small className="text-xs font-bold tabular-nums">{d.val}</small>
                    <i
                      className="block min-h-[3px] w-full rounded-t-[10px]"
                      style={{
                        height: `${(d.val / maxDayVal) * 80}%`,
                        background: 'linear-gradient(#b6e65e, #5fb63a)',
                      }}
                    />
                    <small className="text-xs font-bold">{d.label}</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="ac-card">
              <b className="font-extrabold">Peta 30 juz</b>
              <div className="mt-2 grid grid-cols-10 gap-1">
                {Array.from({ length: 30 }, (_, idx) => {
                  const j = idx + 1;
                  const [done, total] = getJuzProgress(index, player.lv, j);
                  const pct = total > 0 ? (done / total) * 100 : 0;
                  return (
                    <i
                      key={j}
                      title={`Juz ${j}: ${done}/${total}`}
                      className="grid aspect-square place-items-center rounded-lg text-xs font-bold not-italic tabular-nums"
                      style={{
                        background: `linear-gradient(to top, var(--g) ${pct}%, var(--soft) ${pct}%)`,
                      }}
                    >
                      {j}
                    </i>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PENCAPAIAN */}
      {subTab === 'a' && (() => {
        const filteredBadges = BADGE_DEFS.filter((b) => {
          const isUnlocked = Boolean(player.ach[b.id]);
          if (badgeFilter === 'unlocked') return isUnlocked;
          if (badgeFilter === 'locked') return !isUnlocked;
          return true;
        });

        return (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold tabular-nums">
                {unlockedCount} / {BADGE_DEFS.length} lencana
              </p>
              <div className="inline-flex rounded-xl bg-[var(--card)]/85 p-1 shadow-2xs">
                {[
                  { id: 'all' as const, label: `Semua (${BADGE_DEFS.length})` },
                  { id: 'unlocked' as const, label: `Terbuka (${unlockedCount})` },
                  { id: 'locked' as const, label: `Terkunci (${BADGE_DEFS.length - unlockedCount})` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBadgeFilter(opt.id)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                      badgeFilter === opt.id
                        ? 'bg-[var(--g)] text-white shadow-2xs'
                        : 'text-[var(--ink)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredBadges.length === 0 ? (
              <div className="ac-card p-6 text-center text-sm font-bold opacity-80">
                {badgeFilter === 'unlocked'
                  ? 'Belum ada lencana yang terbuka. Ayo main dan hafalkan ayat untuk membukanya!'
                  : 'MasyaAllah, semua lencana sudah berhasil kamu buka!'}
              </div>
            ) : (
              <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3">
                {filteredBadges.map((b) => {
                  const target = b.id === 'p604' ? index.allIds.length : b.target;
                  const cur = Math.min(b.current(player), target);
                  const unlocked = Boolean(player.ach[b.id]);
                  return (
                    <div
                      key={b.id}
                      className="ac-card flex items-center gap-3 !p-3"
                      style={
                        unlocked
                          ? { background: 'linear-gradient(135deg, var(--card), var(--ip))' }
                          : { filter: 'grayscale(1)', opacity: 0.72 }
                      }
                    >
                      <span
                        className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full"
                        style={
                          unlocked
                            ? {
                                background: 'radial-gradient(#fff9d8, #ffd84d)',
                                boxShadow: '0 0 0 3px #ffc83d, 0 0 18px rgba(255,200,61,0.65)',
                              }
                            : { background: 'var(--soft)' }
                        }
                      >
                        <AppIcon name={b.icon} size={34} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <b className="block font-extrabold">{b.name}</b>
                        <small className="block font-bold opacity-80">{b.desc}</small>
                        <div className="ac-bar mt-1 !h-2">
                          <i style={{ width: `${(cur / Math.max(1, target)) * 100}%` }} />
                        </div>
                        <small className="flex items-center gap-1 font-bold opacity-80 tabular-nums">
                          {unlocked ? (
                            <>
                              <span>Terbuka! +20</span>
                              <AppIcon name="coin" size={14} />
                            </>
                          ) : (
                            `${formatIdNumber(cur)} / ${formatIdNumber(target)}`
                          )}
                        </small>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {confirmReset && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="ac-card w-[min(360px,100%)] !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
            <h2 className="text-2xl font-extrabold">Hapus semua progres?</h2>
            <p className="mt-1 text-sm font-bold opacity-80">
              Semua progres, statistik, dan lencana akan dihapus. Nama dan karakter bot tetap tersimpan.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="ac-btn ac-btn--blue !min-h-11 !text-base"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetAll();
                }}
                className="ac-btn ac-btn--red !min-h-11 !text-base"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
