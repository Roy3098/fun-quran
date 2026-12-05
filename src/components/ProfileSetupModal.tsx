import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Camera, Sparkles, Trash2 } from 'lucide-react';
import { AVATAR_CHARACTERS, compressProfileImage, useAvatarPhoto } from '../lib/avatars';
import { BOT_COLORS, BOT_HATS } from '../lib/progress';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';

interface ProfileSetupModalProps {
  open: boolean;
  authUser: User | null;
  initialName: string;
  initialChar: number;
  initialBot: number;
  initialHat: number;
  onSave: (profile: {
    name: string;
    char: number;
    bot: number;
    hat: number;
    photoUrl?: string;
  }) => void;
  onSkip: () => void;
}

function getSuggestedName(initialName: string, authUser: User | null): string {
  const fromPlayer = initialName.trim().slice(0, 14);
  if (fromPlayer) return fromPlayer;
  const fromAuth = (authUser?.displayName?.split(' ')[0] ?? '').trim().slice(0, 14);
  return fromAuth;
}

export function ProfileSetupModal({
  open,
  authUser,
  initialName,
  initialChar,
  initialBot,
  initialHat,
  onSave,
  onSkip,
}: ProfileSetupModalProps) {
  const existingPhoto = useAvatarPhoto(authUser?.uid ?? null);
  const [name, setName] = useState(() => getSuggestedName(initialName, authUser));
  const [char, setChar] = useState(() =>
    Math.max(0, Math.min(AVATAR_CHARACTERS.length - 1, initialChar)),
  );
  const [bot, setBot] = useState(() => Math.max(0, Math.min(BOT_COLORS.length - 1, initialBot)));
  const [hat, setHat] = useState(() => Math.max(0, Math.min(BOT_HATS.length - 1, initialHat)));
  const [photoDraft, setPhotoDraft] = useState<string>('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(getSuggestedName(initialName, authUser));
    setChar(Math.max(0, Math.min(AVATAR_CHARACTERS.length - 1, initialChar)));
    setBot(Math.max(0, Math.min(BOT_COLORS.length - 1, initialBot)));
    setHat(Math.max(0, Math.min(BOT_HATS.length - 1, initialHat)));
    setPhotoDraft(existingPhoto || '');
    setError(null);
  }, [open, authUser?.uid, initialName, initialChar, initialBot, initialHat, existingPhoto]);

  if (!open) return null;

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const compressed = await compressProfileImage(file);
      setPhotoDraft(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto profil.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRandomize = () => {
    setChar(Math.floor(Math.random() * AVATAR_CHARACTERS.length));
    setBot(Math.floor(Math.random() * BOT_COLORS.length));
    setHat(Math.floor(Math.random() * BOT_HATS.length));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 14);
    if (!cleanName) {
      setError('Tulis nama panggilanmu dulu ya!');
      inputRef.current?.focus();
      return;
    }
    onSave({ name: cleanName, char, bot, hat, photoUrl: photoDraft });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-setup-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="ac-card flex max-h-[92dvh] w-[min(480px,100%)] flex-col overflow-hidden !rounded-[30px] !border-[3px] !border-white !p-0 dark:!border-white/20"
      >
        {/* Top Banner with Live Avatar Preview */}
        <div className="relative flex items-center gap-3.5 bg-gradient-to-br from-[#8fd14f] to-[#3fb950] px-4 py-4 text-white sm:px-5">
          <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl border-2 border-white/60 bg-white/20 shadow-xs">
            <BotAvatar
              charIndex={char}
              colorIndex={bot}
              hatIndex={hat}
              photoUrl={photoDraft || undefined}
              size={74}
            />
          </div>

          <div className="min-w-0 flex-1 pr-2">
            <span className="inline-block rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-extrabold">
              Pengaturan Awal
            </span>
            <h2
              id="profile-setup-title"
              className="mt-1 text-lg leading-tight font-extrabold text-white sm:text-xl"
            >
              Atur Profilmu!
            </h2>
            <p className="mt-0.5 text-xs leading-snug font-bold opacity-95">
              Pilih nama panggilan, karakter avatar, atau pasang foto profilmu.
            </p>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <div>
            <label htmlFor="setup-player-name" className="block text-sm font-extrabold">
              Siapa nama panggilanmu?
            </label>
            <input
              ref={inputRef}
              id="setup-player-name"
              type="text"
              maxLength={14}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: Ahmad / Aisyah"
              className="ac-srch mt-1.5 !text-[18px] sm:!text-[20px]"
            />
            {error ? (
              <p role="alert" className="mt-1.5 text-xs font-extrabold text-[#e5484d]">
                {error}
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-bold opacity-70">
                Maksimal 14 huruf • Bisa diubah kapan saja di menu Profil
              </p>
            )}
          </div>

          {/* Photo Picker */}
          <div className="space-y-2 rounded-2xl bg-[var(--soft)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold sm:text-sm">Foto Profil (Opsional)</p>
              <button
                type="button"
                onClick={handleRandomize}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--card)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--gd)] dark:text-[#9ee067]"
              >
                <Sparkles size={12} />
                <span>Acak Avatar</span>
              </button>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoChange(e)}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => photoInputRef.current?.click()}
                className="ac-btn ac-btn--blue !min-h-9 !rounded-xl !px-3 !py-1 !text-xs"
              >
                <Camera size={14} />
                <span>{photoBusy ? 'Memproses…' : photoDraft ? 'Ganti Foto' : 'Unggah Foto'}</span>
              </button>
              {authUser?.photoURL && photoDraft !== authUser.photoURL && (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => setPhotoDraft(authUser.photoURL || '')}
                  className="ac-btn !min-h-9 !rounded-xl !px-3 !py-1 !text-xs"
                >
                  <span>Pakai Foto Google</span>
                </button>
              )}
              {photoDraft && (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => setPhotoDraft('')}
                  className="ac-btn ac-btn--red !min-h-9 !rounded-xl !px-3 !py-1 !text-xs"
                >
                  <Trash2 size={13} />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-extrabold">Pilih Karakter Avatar</p>
            <div className="grid grid-cols-5 gap-1.5">
              {AVATAR_CHARACTERS.map((charDef) => (
                <button
                  key={charDef.id}
                  type="button"
                  aria-pressed={char === charDef.id}
                  onClick={() => setChar(charDef.id)}
                  className="grid cursor-pointer justify-items-center rounded-2xl border-[3px] bg-[var(--soft)] p-1 text-[var(--ink)] transition-colors"
                  style={{ borderColor: char === charDef.id ? 'var(--g)' : 'transparent' }}
                >
                  <BotAvatar charIndex={charDef.id} colorIndex={bot} hatIndex={hat} size={36} />
                  <small className="line-clamp-1 text-[10px] font-bold">{charDef.label}</small>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-extrabold">Pilih Warna Avatar</p>
            <div className="flex flex-wrap gap-2">
              {BOT_COLORS.map((color, idx) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Warna ${idx + 1}`}
                  aria-pressed={bot === idx}
                  onClick={() => setBot(idx)}
                  className={`h-8 w-8 cursor-pointer rounded-full border-[3px] border-white transition-transform ${
                    bot === idx ? 'scale-110 outline-[3px] outline-[var(--g)]' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-extrabold">Pilih Topi &amp; Aksesori</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BOT_HATS.map((hatLabel, idx) => (
                <button
                  key={hatLabel}
                  type="button"
                  aria-pressed={hat === idx}
                  onClick={() => setHat(idx)}
                  className="grid cursor-pointer justify-items-center rounded-2xl border-[3px] bg-[var(--soft)] p-1.5 text-[var(--ink)] transition-colors"
                  style={{ borderColor: hat === idx ? 'var(--g)' : 'transparent' }}
                >
                  <BotAvatar charIndex={char} colorIndex={bot} hatIndex={idx} size={38} />
                  <small className="text-[10.5px] font-bold">{hatLabel}</small>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-black/8 bg-[var(--soft)]/55 px-4 py-3.5 dark:border-white/10 sm:px-5">
          <button type="submit" className="ac-btn w-full !min-h-11 !text-sm sm:!text-base">
            <AppIcon name="check" size={18} />
            <span>Simpan &amp; Mulai Belajar</span>
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="w-full cursor-pointer py-1 text-center text-xs font-extrabold opacity-70 transition hover:opacity-100"
          >
            Nanti Saja (Atur di Profil)
          </button>
        </div>
      </form>
    </div>
  );
}
