import type { FunLevel, FunPlayMode, PlayerState } from '../types/quran';
import type { MushafIndex } from './mushaf';
import type { IconName } from '../components/AppIcon';
import { DEFAULT_QARI_CODE } from './audio';

export const BOT_COLORS = [
  '#3b82f6',
  '#ec4899',
  '#22c55e',
  '#f97316',
  '#8b5cf6',
  '#14b8a6',
  '#ef4444',
  '#eab308',
  '#10b981',
  '#0ea5e9',
  '#6366f1',
  '#f43f5e',
  '#f59e0b',
  '#06b6d4',
  '#a855f7',
  '#475569',
];

export const BOT_HATS = [
  'Tanpa',
  'Peci Putih',
  'Kopiah',
  'Topi Santai',
  'Koboi',
  'Bucket',
  'Mahkota',
  'Sorban',
  'Hijab',
  'Kacamata',
  'Wisuda',
  'Baret',
];

export const DAILY_WORD_GOAL = 50;

export interface BadgeDef {
  id: string;
  icon: IconName;
  name: string;
  desc: string;
  current: (p: PlayerState) => number;
  target: number;
}

export const BADGE_DEFS: BadgeDef[] = [
  { id: 'p1', icon: 'sprout', name: 'Langkah Pertama', desc: 'Selesaikan 1 halaman', current: (p) => p.pd, target: 1 },
  { id: 'p5', icon: 'chick', name: 'Anak Rajin', desc: 'Selesaikan 5 halaman', current: (p) => p.pd, target: 5 },
  { id: 'p20', icon: 'rocket', name: 'Pelari Cepat', desc: 'Selesaikan 20 halaman', current: (p) => p.pd, target: 20 },
  { id: 'p100', icon: 'medal', name: 'Juara Halaman', desc: 'Selesaikan 100 halaman', current: (p) => p.pd, target: 100 },
  { id: 'p604', icon: 'crown', name: 'Khatam Mushaf', desc: 'Selesaikan semua level', current: (p) => p.pd, target: 618 },
  { id: 'j1', icon: 'bookg', name: 'Juz Pertama', desc: 'Selesaikan 1 juz', current: (p) => p.jd, target: 1 },
  { id: 'j10', icon: 'books', name: 'Sepuluh Juz', desc: 'Selesaikan 10 juz', current: (p) => p.jd, target: 10 },
  { id: 'j30', icon: 'star2', name: 'Khatam 30 Juz', desc: 'Selesaikan semua juz', current: (p) => p.jd, target: 30 },
  { id: 's1', icon: 'moon', name: 'Surat Pertama', desc: 'Selesaikan 1 surat', current: (p) => p.sd, target: 1 },
  { id: 's10', icon: 'mosque', name: 'Sepuluh Surat', desc: 'Selesaikan 10 surat', current: (p) => p.sd, target: 10 },
  { id: 'c5', icon: 'fire', name: 'Combo x5', desc: 'Susun 5 kata beruntun tanpa salah', current: (p) => p.bc, target: 5 },
  { id: 'c15', icon: 'bolt', name: 'Combo x15', desc: 'Susun 15 kata beruntun', current: (p) => p.bc, target: 15 },
  { id: 'c30', icon: 'burst', name: 'Combo x30', desc: 'Susun 30 kata beruntun', current: (p) => p.bc, target: 30 },
  { id: 't1', icon: 'star', name: 'Bintang Tiga', desc: 'Raih 3 bintang di 1 halaman', current: (p) => p.p3, target: 1 },
  { id: 't10', icon: 'shoot', name: 'Sempurna x10', desc: 'Raih 3 bintang di 10 halaman', current: (p) => p.p3, target: 10 },
  { id: 'w1', icon: 'note', name: 'Seribu Kata', desc: 'Susun 1.000 kata benar', current: (p) => p.ok, target: 1000 },
  { id: 'w10', icon: 'trophy', name: 'Sepuluh Ribu Kata', desc: 'Susun 10.000 kata benar', current: (p) => p.ok, target: 10000 },
  { id: 'd3', icon: 'cal', name: '3 Hari Berturut', desc: 'Main 3 hari berturut-turut', current: (p) => p.bs, target: 3 },
  { id: 'd7', icon: 'cal', name: 'Seminggu Penuh', desc: 'Main 7 hari berturut-turut', current: (p) => p.bs, target: 7 },
  { id: 'd30', icon: 'shield', name: 'Sebulan Penuh', desc: 'Main 30 hari berturut-turut', current: (p) => p.bs, target: 30 },
  { id: 'h1', icon: 'book', name: 'Penghafal Cilik', desc: 'Hafalkan 1 halaman', current: (p) => p.hd, target: 1 },
  { id: 'h10', icon: 'brain', name: 'Pejuang Hafalan', desc: 'Hafalkan 10 halaman', current: (p) => p.hd, target: 10 },
  { id: 'h50', icon: 'gem', name: 'Hafidz Hebat', desc: 'Hafalkan 50 halaman', current: (p) => p.hd, target: 50 },
  { id: 'r20', icon: 'repeat', name: 'Rajin Muraja’ah', desc: 'Selesaikan 20 kali hafalan/ulangan', current: (p) => p.hr, target: 20 },
  { id: 'ta', icon: 'note', name: 'Penerjemah Cilik', desc: 'Selesaikan 5 level Susun Arti', current: (p) => p.nt, target: 5 },
  { id: 'n2', icon: 'target', name: 'Tanpa Bayangan', desc: 'Selesaikan 10 level tanpa bayangan', current: (p) => p.n2, target: 10 },
];

export const dateStr = (d: Date) => d.toLocaleDateString('sv-SE');
export const todayStr = () => dateStr(new Date());
export const yesterdayStr = () => dateStr(new Date(Date.now() - 864e5));

export function getProgressKey(unitId: number, mode: FunPlayMode = 'a', level: FunLevel = 2): string {
  return mode === 'a' && level === 2 ? String(unitId) : `${unitId}:${mode}${level}`;
}

export function getModeStars(
  lv: Record<string, number>,
  unitId: number,
  mode: FunPlayMode,
  level: FunLevel,
): number {
  return lv[getProgressKey(unitId, mode, level)] ?? 0;
}

export function getAnyStars(lv: Record<string, number>, unitId: number): number {
  return Math.max(
    lv[String(unitId)] ?? 0,
    lv[`${unitId}:a1`] ?? 0,
    lv[`${unitId}:t1`] ?? 0,
    lv[`${unitId}:t2`] ?? 0,
  );
}

export function createFreshState(): PlayerState {
  return {
    name: '',
    char: 0,
    bot: 0,
    hat: 0,
    coins: 0,
    snd: 1,
    theme: 'light',
    qari: DEFAULT_QARI_CODE,
    tafsirId: 'ibnu_katsir',
    md: 'a',
    ll: 2,
    lv: {},
    prog: {},
    ok: 0,
    bad: 0,
    ms: 0,
    bc: 0,
    stars: 0,
    days: {},
    streak: 0,
    bs: 0,
    last: '',
    ach: {},
    pd: 0,
    jd: 0,
    sd: 0,
    p3: 0,
    nt: 0,
    n2: 0,
    cp: 0,
    hf: {},
    hd: 0,
    hr: 0,
    hcp: 0,
    mg: {},
  };
}

const GUEST_STORAGE_KEY = 'ayatceria_v3_guest';
const LEGACY_STORAGE_KEY = 'ayatceria_v3';

const VALID_TAFSIRS = new Set(['ibnu_katsir', 'jalalain', 'saadi', 'al_mukhtasar']);

export function getPlayerStorageKey(uid?: string | null): string {
  return uid ? `ayatceria_v3_uid_${uid}` : GUEST_STORAGE_KEY;
}

export function loadPlayerState(uid?: string | null): PlayerState {
  const base = createFreshState();
  try {
    const key = getPlayerStorageKey(uid);
    const scoped = localStorage.getItem(key);
    if (scoped) {
      const merged = { ...base, ...JSON.parse(scoped) } as PlayerState;
      if (!VALID_TAFSIRS.has(merged.tafsirId)) merged.tafsirId = 'ibnu_katsir';
      return merged;
    }
    if (!uid) {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY) ?? localStorage.getItem('ayatceria2');
      if (legacy) {
        const merged = { ...base, ...JSON.parse(legacy) } as PlayerState;
        if (!VALID_TAFSIRS.has(merged.tafsirId)) merged.tafsirId = 'ibnu_katsir';
        return merged;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return base;
}

export function savePlayerState(state: PlayerState, uid?: string | null) {
  try {
    localStorage.setItem(getPlayerStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLegacyPlayerStorage() {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem('ayatceria2');
  } catch {
    // Ignore storage errors
  }
}

export function clearGuestPlayerState() {
  try {
    localStorage.removeItem(GUEST_STORAGE_KEY);
    clearLegacyPlayerStorage();
  } catch {
    // Ignore storage errors
  }
}

export function hasAnyProgress(state: PlayerState): boolean {
  return (
    state.pd > 0 ||
    state.hd > 0 ||
    state.ok > 0 ||
    state.coins > 0 ||
    state.stars > 0 ||
    Object.keys(state.lv).length > 0 ||
    Object.keys(state.hf).length > 0
  );
}

export function getJuzProgress(
  idx: MushafIndex,
  lv: Record<string, number>,
  juz: number,
  mode?: FunPlayMode,
  level?: FunLevel,
): [number, number] {
  const list = idx.juzLevels[juz] ?? [];
  let done = 0;
  for (const id of list) {
    const has = mode && level ? getModeStars(lv, id, mode, level) : getAnyStars(lv, id);
    if (has) done++;
  }
  return [done, list.length];
}

export function recalculateStats(state: PlayerState, idx: MushafIndex): PlayerState {
  const pd = idx.allIds.filter((id) => getAnyStars(state.lv, id) > 0).length;
  const p3 = Object.keys(idx.units).filter((k) => getAnyStars(state.lv, Number(k)) === 3).length;
  const nt = Object.entries(state.lv).filter(([k, v]) => k.includes(':t') && v > 0).length;
  const n2 = Object.entries(state.lv).filter(
    ([k, v]) => (!k.includes(':') || k.endsWith('2')) && v > 0,
  ).length;

  let jd = 0;
  for (let j = 1; j <= 30; j++) {
    const [d, n] = getJuzProgress(idx, state.lv, j);
    if (n > 0 && d === n) jd++;
  }

  let sd = 0;
  for (let s = 1; s <= 114; s++) {
    const segs = idx.surahSegments[s] ?? [];
    const pages = idx.surahPages[s] ?? [];
    if (
      (segs.length > 0 && segs.every((id) => getAnyStars(state.lv, id) > 0)) ||
      (pages.length > 0 && pages.every((id) => getAnyStars(state.lv, id) > 0))
    ) {
      sd++;
    }
  }

  const hRecords = idx.allIds.map((id) => state.hf[id]).filter(Boolean);
  const hd = hRecords.filter((r) => r.s === 2).length;
  const hr = hRecords.reduce((acc, r) => acc + r.r, 0);

  return { ...state, pd, p3, nt, n2, jd, sd, hd, hr };
}

export function getCurrentStreak(state: PlayerState): number {
  return state.last === todayStr() || state.last === yesterdayStr() ? state.streak : 0;
}

export function touchDailyActivity(state: PlayerState, wordsDelta = 1): PlayerState {
  const today = todayStr();
  let streak = state.streak;
  let bs = state.bs;
  let last = state.last;
  let days = { ...state.days };

  if (last !== today) {
    streak = last === yesterdayStr() ? streak + 1 : 1;
    bs = Math.max(bs, streak);
    last = today;
    const recentKeys = Object.keys(days).sort().slice(-14);
    const trimmed: Record<string, number> = {};
    recentKeys.forEach((k) => {
      trimmed[k] = days[k];
    });
    days = trimmed;
  }

  days[today] = (days[today] ?? 0) + wordsDelta;
  return { ...state, streak, bs, last, days };
}

export function getDueReviewIds(state: PlayerState): number[] {
  const todayMs = new Date(todayStr()).getTime();
  return Object.entries(state.hf)
    .filter(([, rec]) => rec.s === 2 && (todayMs - new Date(rec.d).getTime()) / 864e5 >= 3)
    .sort((a, b) => (a[1].d < b[1].d ? -1 : 1))
    .map(([id]) => Number(id));
}

export function checkNewBadges(
  state: PlayerState,
  allCount: number,
): { nextState: PlayerState; unlocked: BadgeDef[] } {
  const unlocked: BadgeDef[] = [];
  const ach = { ...state.ach };
  let coins = state.coins;

  for (const def of BADGE_DEFS) {
    const target = def.id === 'p604' ? allCount : def.target;
    if (!ach[def.id] && def.current(state) >= target) {
      ach[def.id] = 1;
      coins += 20;
      unlocked.push(def);
    }
  }

  return { nextState: { ...state, ach, coins }, unlocked };
}

export function getNextBadge(state: PlayerState, allCount: number): BadgeDef | null {
  let best: BadgeDef | null = null;
  let bestRatio = -1;
  for (const def of BADGE_DEFS) {
    if (!state.ach[def.id]) {
      const target = def.id === 'p604' ? allCount : def.target;
      const ratio = Math.min(def.current(state) / target, 0.999);
      if (ratio > bestRatio) {
        bestRatio = ratio;
        best = { ...def, target };
      }
    }
  }
  return best;
}

export function formatIdNumber(n: number): string {
  return n.toLocaleString('id-ID');
}
