import { Swords, X } from 'lucide-react';
import type { DuelRoom } from '../lib/duels';
import { GAME_CATALOG, formatScopeLabel } from '../lib/quiz';
import { BotAvatar } from './BotAvatar';

interface FloatingDuelInviteProps {
  invites: DuelRoom[];
  busyRoomCode: string | null;
  onAccept: (room: DuelRoom) => void;
  onDecline: (room: DuelRoom) => void;
  onDismiss: (roomCode: string) => void;
}

export function FloatingDuelInvite({
  invites,
  busyRoomCode,
  onAccept,
  onDecline,
  onDismiss,
}: FloatingDuelInviteProps) {
  const invite = invites[0];
  if (!invite) return null;

  const gameTitle =
    GAME_CATALOG.find((g) => g.id === invite.gameType)?.title ?? 'Duel Qur’an';
  const isBusy = busyRoomCode === invite.roomCode;

  return (
    <aside
      role="dialog"
      aria-live="polite"
      aria-label={`Ajakan duel dari ${invite.hostName}`}
      className="animate-word-pop fixed inset-x-2.5 bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-[430px] rounded-3xl border-2 border-[#fbbf24] bg-[var(--card)]/96 p-3 shadow-[0_12px_30px_rgba(0,0,0,0.2)] backdrop-blur-md lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[390px]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#fff0b3] text-[#9a3412] dark:bg-[#5c3d0a] dark:text-[#fde68a]">
            <Swords size={17} />
          </span>
          <div className="min-w-0">
            <b className="block truncate text-xs font-extrabold text-[#b45309] dark:text-[#fde68a] sm:text-sm">
              Ajakan Duel Qur’an!
            </b>
            {invites.length > 1 && (
              <small className="block text-[11px] font-bold opacity-75">
                +{invites.length - 1} tantangan lainnya menunggu
              </small>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(invite.roomCode)}
          aria-label="Tutup sementara ajakan duel"
          className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-2xl text-[var(--ink)]/75 transition hover:bg-black/8 dark:hover:bg-white/10"
        >
          <X size={18} />
        </button>
      </div>

      <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl bg-[var(--soft)]/85 px-2.5 py-2">
        <BotAvatar
          charIndex={invite.hostChar}
          colorIndex={invite.hostBot}
          hatIndex={invite.hostHat}
          uid={invite.hostUid}
          size={44}
        />
        <div className="min-w-0 flex-1">
          <b className="block truncate text-sm font-extrabold">
            {invite.hostName} menantangmu!
          </b>
          <small className="block truncate text-xs font-bold opacity-80">
            {gameTitle} · {formatScopeLabel(invite.scope)} · {invite.roomCode}
          </small>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onAccept(invite)}
          className="ac-btn !min-h-[44px] !rounded-2xl !px-3 !py-1.5 !text-sm"
        >
          {isBusy ? 'Masuk…' : 'Terima Duel'}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDecline(invite)}
          className="ac-btn ac-btn--red !min-h-[44px] !rounded-2xl !px-3 !py-1.5 !text-sm"
        >
          Tolak
        </button>
      </div>
    </aside>
  );
}
