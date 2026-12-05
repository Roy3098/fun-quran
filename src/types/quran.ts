export type NavTab = 'dash' | 'fun' | 'hifdz' | 'game' | 'prof';

export type FunPlayMode = 'a' | 't'; // 'a' = Susun Ayat, 't' = Susun Arti
export type FunLevel = 1 | 2 | 3; // 1 = Ada bayangan, 2 = Tanpa bayangan, 3 = Tanpa bayangan + Timer
export type MiniGameLevel = 1 | 2 | 3; // 1 = Santai, 2 = Cepat (Timer), 3 = Kilat (Timer Ketat)

export interface SurahMeta {
  no: number;
  ar: string;
  id: string;
  arti: string;
  ayat: number;
  turun: string;
  arBanner: string;
  arShort: string;
  quranoSlug: string;
}

export type MushafLineTuple =
  | [0, number] // Surah header banner (surahNo)
  | [1] // Basmalah
  | [2, number, number, ...(string | number)[]] // Line: [2, widthPct, scale, ...wordsOrAyahNumbers]
  | [3, number]; // Page divider inside Juz 30 multi-page surahs

export interface MushafUnit {
  id: number;
  k: 'p' | 's' | 'c'; // page, surah (juz 30), clipped surah segment
  no?: number;
  s: number[]; // surahs appearing in unit
  L: MushafLineTuple[];
  pg?: number[];
  hl: string; // e.g. "hal 1"
  t: string; // e.g. "hal 1" or "surat Al-Fatihah"
  j: number; // juz 1..30
  W: string[]; // flat word list
}

export interface WordLocation {
  wordIndex: number;
  text: string;
  surah: number;
  ayah: number;
  ayahGroup: number;
}

export interface PageAyahRef {
  surah: number;
  ayah: number;
  groupIndex: number;
  label: string;
}

export interface UnitAyahGroup {
  surah: number;
  ayah: number;
  words: string[];
}

export type UnitLayoutItem =
  | { type: 'banner'; surah: number }
  | { type: 'basmalah' }
  | { type: 'group'; groupIndex: number };

export interface FunProgress {
  p: number;
  h: number;
  st: number;
  mis: number;
  cb: number;
  done?: 1;
  w?: string[];
}

export interface HifdzRecord {
  s: 1 | 2; // 1 = learning, 2 = memorized
  r: number; // repeat/murajaah count
  d: string; // YYYY-MM-DD
  w?: string[];
}

export interface PlayerState {
  name: string;
  char: number;
  bot: number;
  hat: number;
  coins: number;
  snd: number;
  theme: 'light' | 'dark';
  qari: string;
  tafsirId: TafsirEditionId;
  md: FunPlayMode;
  ll: FunLevel;
  lv: Record<string, number>;
  prog: Record<string, FunProgress>;
  ok: number;
  bad: number;
  ms: number;
  bc: number;
  stars: number;
  days: Record<string, number>;
  streak: number;
  bs: number;
  last: string;
  ach: Record<string, number>;
  pd: number;
  jd: number;
  sd: number;
  p3: number;
  nt: number;
  n2: number;
  cp: number;
  hf: Record<number, HifdzRecord>;
  hd: number;
  hr: number;
  hcp: number;
  mg?: Record<string, number>;
}

export type TafsirEditionId =
  | 'ibnu_katsir'
  | 'jalalain'
  | 'saadi'
  | 'al_mukhtasar';

export interface TafsirEdition {
  id: TafsirEditionId;
  name: string;
  shortName: string;
  author: string;
  description: string;
}

export interface SurahAyahApi {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio: Record<string, string>;
}

export interface SurahDetailApi {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
  deskripsi: string;
  audioFull: Record<string, string>;
  ayat: SurahAyahApi[];
}
