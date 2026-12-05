import { useEffect, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { AppIcon } from './AppIcon';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setDismissed(false);
    }
  }, [isOnline]);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="status"
      className="mx-auto flex w-full max-w-[540px] flex-none items-center justify-between gap-2 rounded-2xl border border-white/50 bg-[#f59e0b] px-3 py-1.5 text-xs font-extrabold text-white shadow-[0_3px_0_#c27a06] lg:max-w-[1160px] xl:max-w-[1260px]"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <AppIcon name="bolt" size={14} />
        <span className="truncate">Mode Offline — Data tersimpan di perangkat</span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Tutup pemberitahuan offline"
        className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full bg-white/20 text-[11px] font-extrabold text-white hover:bg-white/30"
      >
        ✕
      </button>
    </div>
  );
}
