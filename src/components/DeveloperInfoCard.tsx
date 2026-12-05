import { AppIcon } from './AppIcon';

export function DeveloperInfoCard() {
  return (
    <section className="ac-card space-y-2.5 !p-4">
      <div className="flex items-center gap-2.5">
        <img
          src="/assets/aistudio/file_000000004a9c8211a8a3a3315f4877a8_955f5b22.png"
          alt="Logo Fun Qur'an"
          className="h-11 w-11 shrink-0 rounded-2xl border border-white/70 object-cover shadow-xs"
        />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-base leading-tight font-extrabold">
            <AppIcon name="mosque" size={16} />
            <span>Info Pengembang</span>
          </h3>
          <p className="text-xs font-bold opacity-75">
            Fun Qur’an — Platform Belajar &amp; Hifdz Al-Qur’an
          </p>
        </div>
      </div>

      <div className="space-y-1.5 rounded-2xl bg-[var(--soft)] p-3 text-xs font-bold leading-relaxed">
        <div className="flex items-center justify-between gap-2">
          <span className="opacity-75">Pengembang</span>
          <span className="text-right font-extrabold">Tim Pengembang Fun Qur’an</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="opacity-75">Kontak &amp; Masukan</span>
          <a
            href="mailto:akhirzaman998@gmail.com"
            className="truncate font-extrabold text-[var(--gd)] underline decoration-2 underline-offset-2 dark:text-[#9ee067]"
          >
            akhirzaman998@gmail.com
          </a>
        </div>
        <div className="border-t border-black/10 pt-1.5 text-[11px] font-semibold opacity-80 dark:border-white/10">
          Mushaf Madinah (KFGQPC 1441H) · Font QMH DigitalKhatt (OFL) · Terjemah Bahasa Indonesia &amp; Kitab Tafsir Ibnu Katsir, Al-Jalalain, As-Sa’di, dan Al-Mukhtasar.
        </div>
      </div>
    </section>
  );
}
