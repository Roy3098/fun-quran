import type { IconName } from '../components/AppIcon';
import type { MiniGameLevel } from '../types/quran';
import { SURAHS, extractUnitAyahGroups, type MushafIndex } from './mushaf';

export type MiniGameId =
  | 'lanjut'
  | 'sebelum'
  | 'hilang'
  | 'ujung'
  | 'awal'
  | 'potongan'
  | 'surat'
  | 'arti';

export const MINI_GAME_IDS: readonly MiniGameId[] = [
  'lanjut',
  'sebelum',
  'hilang',
  'ujung',
  'awal',
  'potongan',
  'surat',
  'arti',
] as const;

export function isMiniGameId(val: unknown): val is MiniGameId {
  return typeof val === 'string' && (MINI_GAME_IDS as readonly string[]).includes(val);
}

export interface AyahEntry {
  key: string;
  surah: number;
  ayah: number;
  juz: number;
  words: string[];
  text: string;
  translation: string;
}

export interface QuizOption {
  id: string;
  label: string;
  subLabel?: string;
  isRtl?: boolean;
  isCorrect: boolean;
}

export interface QuizQuestion {
  surah: number;
  ayah: number;
  questionKind?: MiniGameId;
  promptLabel: string;
  arabicPrompt: string;
  arabicAfter?: string;
  blankLabel?: string;
  maskedTail?: boolean;
  compactGridOptions?: boolean;
  revealAudioOnlyAfterPick?: boolean;
  hintTranslation?: string;
  answerInfo: string;
  options: QuizOption[];
}

export interface MiniGameLevelConfig {
  level: MiniGameLevel;
  title: string;
  badge: string;
  desc: string;
  rounds: number;
  hearts: number;
  timed: boolean;
  scoreMult: number;
  bonusCoins: number;
}

export const MINI_GAME_LEVELS: readonly MiniGameLevelConfig[] = [
  {
    level: 1,
    title: 'L1 · Santai',
    badge: 'Tanpa timer',
    desc: '8 soal · 1x',
    rounds: 8,
    hearts: 5,
    timed: false,
    scoreMult: 1,
    bonusCoins: 0,
  },
  {
    level: 2,
    title: 'L2 · Cepat',
    badge: 'Timer otomatis',
    desc: '10 soal · 1.5x',
    rounds: 10,
    hearts: 5,
    timed: true,
    scoreMult: 1.5,
    bonusCoins: 3,
  },
  {
    level: 3,
    title: 'L3 · Kilat',
    badge: 'Timer ketat',
    desc: '12 soal · 2x',
    rounds: 12,
    hearts: 4,
    timed: true,
    scoreMult: 2,
    bonusCoins: 6,
  },
] as const;

export const GAME_CATALOG: Array<{
  id: MiniGameId;
  title: string;
  subtitle: string;
  icon: IconName;
  accentBg: string;
  badgeText: string;
}> = [
  {
    id: 'lanjut',
    title: 'Tebak Lanjut Ayat',
    subtitle: 'Pilih sambungan ayat berikutnya setelah ayat yang tampil.',
    icon: 'next',
    accentBg: 'bg-[#d9f5d0]',
    badgeText: 'Sambung Ayat',
  },
  {
    id: 'sebelum',
    title: 'Tebak Ayat Sebelumnya',
    subtitle: 'Uji kekuatan hafalan mundur dengan menebak ayat sebelum yang tampil.',
    icon: 'prev',
    accentBg: 'bg-[#e0f2fe]',
    badgeText: 'Mundur Ayat',
  },
  {
    id: 'hilang',
    title: 'Tebak Kata Hilang',
    subtitle: 'Lengkapi satu kata di tengah ayat yang sengaja disembunyikan.',
    icon: 'eyeoff',
    accentBg: 'bg-[#ede9fe]',
    badgeText: 'Kata Hilang',
  },
  {
    id: 'ujung',
    title: 'Sambung Akhir Ayat',
    subtitle: 'Lengkapi penutup (ujung) ayat yang sengaja dikosongkan.',
    icon: 'target',
    accentBg: 'bg-[#ffe3c2]',
    badgeText: 'Fokus Ujung',
  },
  {
    id: 'awal',
    title: 'Tebak Awal Ayat',
    subtitle: 'Kenali kalimat pembuka ayat dari sambungan bagian tengah hingga akhir.',
    icon: 'rocket',
    accentBg: 'bg-[#fce7f3]',
    badgeText: 'Pembuka Ayat',
  },
  {
    id: 'potongan',
    title: 'Tebak Surat (Potongan)',
    subtitle: 'Tebak nama surat hanya dari beberapa kata potongan atau akhir ayat.',
    icon: 'books',
    accentBg: 'bg-[#d1fae5]',
    badgeText: 'Potongan Ayat',
  },
  {
    id: 'surat',
    title: 'Tebak Nama Surat',
    subtitle: 'Kenali nama surat dari satu ayat penuh atau bacaan murottal.',
    icon: 'bookg',
    accentBg: 'bg-[#d6ecff]',
    badgeText: 'Kenal Surat',
  },
  {
    id: 'arti',
    title: 'Tebak Arti Ayat',
    subtitle: 'Cocokkan ayat Al-Qur’an dengan arti Bahasa Indonesia yang tepat.',
    icon: 'tafsir',
    accentBg: 'bg-[#fff0b3]',
    badgeText: 'Makna Ayat',
  },
];

export function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandomDistinct<T>(
  arr: T[],
  count: number,
  excludePredicate: (item: T) => boolean,
  rng: () => number,
): T[] {
  const filtered = arr.filter((x) => !excludePredicate(x));
  return shuffleWithRng(filtered, rng).slice(0, count);
}

/**
 * Ensures we pick genuine Arabic words rather than standalone Uthmani waqf/stop symbols.
 */
function isRealArabicWord(word: string): boolean {
  const letters = word.match(/[\u0621-\u064A\u0671]/g);
  return Boolean(letters && letters.length >= 2);
}

export function buildAyahPool(index: MushafIndex, scope: string): AyahEntry[] {
  const map = new Map<string, AyahEntry>();

  for (const id of index.allIds) {
    const u = index.units[id];
    if (!u) continue;
    if (scope === 'juz30' && u.j !== 30) continue;
    if (scope === 'juz1_5' && (u.j < 1 || u.j > 5)) continue;
    if (scope.startsWith('juz:') && u.j !== Number(scope.slice(4))) continue;

    const { groups } = extractUnitAyahGroups(u);
    for (const g of groups) {
      if (g.ayah <= 0 || g.words.length === 0) continue;
      const key = `${g.surah}:${g.ayah}`;
      const existing = map.get(key);
      const tr = index.translations[g.surah - 1]?.[g.ayah - 1] ?? '';
      if (existing) {
        existing.words = [...existing.words, ...g.words];
        existing.text = existing.words.join(' ');
      } else {
        map.set(key, {
          key,
          surah: g.surah,
          ayah: g.ayah,
          juz: u.j,
          words: [...g.words],
          text: g.words.join(' '),
          translation: tr,
        });
      }
    }
  }

  return [...map.values()];
}

export function generateQuizQuestionsFromPool(
  ayahPool: AyahEntry[],
  gameId: MiniGameId,
  totalRounds: number,
  seed?: number,
): QuizQuestion[] {
  const rng = typeof seed === 'number' ? createSeededRng(seed) : Math.random;
  const ayahByKey = new Map<string, AyahEntry>();
  ayahPool.forEach((a) => ayahByKey.set(a.key, a));

  const qs: QuizQuestion[] = [];

  if (gameId === 'lanjut') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => ayahByKey.has(`${a.surah}:${a.ayah + 1}`)),
      rng,
    );
    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const nxt = ayahByKey.get(`${cur.surah}:${cur.ayah + 1}`);
      if (!nxt) continue;

      const distractors = pickRandomDistinct(
        ayahPool,
        3,
        (item) => item.key === nxt.key || item.text === nxt.text,
        rng,
      );
      if (distractors.length < 3) continue;

      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;
      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Apa ayat selanjutnya?`,
        arabicPrompt: cur.text,
        hintTranslation: cur.translation,
        answerInfo: `Lanjutannya adalah ${surahName} ayat ${nxt.ayah}: "${nxt.translation}"`,
        options: shuffleWithRng(
          [
            { id: nxt.key, label: nxt.text, isRtl: true, isCorrect: true },
            ...distractors.map((d) => ({
              id: d.key,
              label: d.text,
              isRtl: true,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'sebelum') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.ayah > 1 && ayahByKey.has(`${a.surah}:${a.ayah - 1}`)),
      rng,
    );
    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const prevAyah = ayahByKey.get(`${cur.surah}:${cur.ayah - 1}`);
      if (!prevAyah) continue;

      const distractors = pickRandomDistinct(
        ayahPool,
        3,
        (item) =>
          item.key === prevAyah.key ||
          item.key === cur.key ||
          item.text === prevAyah.text ||
          item.text === cur.text,
        rng,
      );
      if (distractors.length < 3) continue;

      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;
      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Apa ayat sebelumnya?`,
        arabicPrompt: cur.text,
        hintTranslation: cur.translation,
        answerInfo: `Ayat sebelumnya adalah ${surahName} ayat ${prevAyah.ayah}: "${prevAyah.translation}"`,
        options: shuffleWithRng(
          [
            { id: prevAyah.key, label: prevAyah.text, isRtl: true, isCorrect: true },
            ...distractors.map((d) => ({
              id: d.key,
              label: d.text,
              isRtl: true,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'hilang') {
    const allRealWords = shuffleWithRng(
      Array.from(
        new Set(
          ayahPool.flatMap((a) => a.words.filter((w) => isRealArabicWord(w))),
        ),
      ),
      rng,
    );
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.words.length >= 4),
      rng,
    );

    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const interiorIndices: number[] = [];
      for (let idx = 1; idx <= cur.words.length - 2; idx++) {
        if (isRealArabicWord(cur.words[idx])) {
          interiorIndices.push(idx);
        }
      }
      if (interiorIndices.length === 0) continue;

      const missingIdx = interiorIndices[Math.floor(rng() * interiorIndices.length)];
      const missingWord = cur.words[missingIdx];
      const beforeText = cur.words.slice(0, missingIdx).join(' ');
      const afterText = cur.words.slice(missingIdx + 1).join(' ');

      const sameLengthPool = allRealWords.filter(
        (w) => w !== missingWord && Math.abs(w.length - missingWord.length) <= 3,
      );
      const wordDistractors = pickRandomDistinct(
        sameLengthPool.length >= 10 ? sameLengthPool : allRealWords,
        3,
        (w) => w === missingWord,
        rng,
      );
      if (wordDistractors.length < 3) continue;

      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;
      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Tebak kata yang hilang:`,
        arabicPrompt: beforeText,
        blankLabel: '… kata hilang …',
        arabicAfter: afterText,
        compactGridOptions: true,
        revealAudioOnlyAfterPick: true,
        hintTranslation: cur.translation,
        answerInfo: `Kata yang benar: "${missingWord}" — Lengkapnya: ${cur.text}`,
        options: shuffleWithRng(
          [
            { id: `${cur.key}-ans`, label: missingWord, isRtl: true, isCorrect: true },
            ...wordDistractors.map((w, i) => ({
              id: `${cur.key}-d${i}`,
              label: w,
              isRtl: true,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'ujung') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.words.length >= 5),
      rng,
    );
    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const tailCount = cur.words.length >= 9 ? 3 : 2;
      const headText = cur.words.slice(0, cur.words.length - tailCount).join(' ');
      const tailText = cur.words.slice(cur.words.length - tailCount).join(' ');

      const seenTails = new Set<string>([tailText]);
      const distractorTails: Array<{ id: string; text: string }> = [];
      for (const item of shuffleWithRng(candidates, rng)) {
        if (distractorTails.length >= 3) break;
        if (item.key === cur.key) continue;
        const dCount = item.words.length >= 9 ? 3 : 2;
        const dTail = item.words.slice(item.words.length - dCount).join(' ');
        if (!seenTails.has(dTail)) {
          seenTails.add(dTail);
          distractorTails.push({ id: item.key, text: dTail });
        }
      }
      if (distractorTails.length < 3) continue;

      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;
      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Lengkapi ujung ayat:`,
        arabicPrompt: headText,
        maskedTail: true,
        blankLabel: '… ujung ayat …',
        revealAudioOnlyAfterPick: true,
        hintTranslation: cur.translation,
        answerInfo: `Lengkapnya: ${cur.text}`,
        options: shuffleWithRng(
          [
            { id: cur.key, label: tailText, isRtl: true, isCorrect: true },
            ...distractorTails.map((d) => ({
              id: d.id,
              label: d.text,
              isRtl: true,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'awal') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.words.length >= 5),
      rng,
    );
    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const headCount = cur.words.length >= 9 ? 3 : 2;
      const headText = cur.words.slice(0, headCount).join(' ');
      const restText = cur.words.slice(headCount).join(' ');

      const seenHeads = new Set<string>([headText]);
      const distractorHeads: Array<{ id: string; text: string }> = [];
      for (const item of shuffleWithRng(candidates, rng)) {
        if (distractorHeads.length >= 3) break;
        if (item.key === cur.key) continue;
        const dCount = item.words.length >= 9 ? 3 : 2;
        const dHead = item.words.slice(0, dCount).join(' ');
        if (!seenHeads.has(dHead)) {
          seenHeads.add(dHead);
          distractorHeads.push({ id: item.key, text: dHead });
        }
      }
      if (distractorHeads.length < 3) continue;

      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;
      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Tebak pembuka ayat:`,
        arabicPrompt: '',
        blankLabel: '… awal ayat …',
        arabicAfter: restText,
        revealAudioOnlyAfterPick: true,
        hintTranslation: cur.translation,
        answerInfo: `Lengkapnya: ${cur.text}`,
        options: shuffleWithRng(
          [
            { id: cur.key, label: headText, isRtl: true, isCorrect: true },
            ...distractorHeads.map((d) => ({
              id: d.id,
              label: d.text,
              isRtl: true,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'potongan') {
    const scopeSurahIds = [...new Set(ayahPool.map((a) => a.surah))];
    const distractorPool =
      scopeSurahIds.length >= 4 ? SURAHS.filter((s) => scopeSurahIds.includes(s.no)) : SURAHS;
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.words.length >= 4),
      rng,
    );

    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const correctMeta = SURAHS[cur.surah - 1];
      if (!correctMeta) continue;

      const useTail = rng() < 0.48;
      let fragLen = cur.words.length >= 7 ? 3 : 2;
      let startIdx = useTail
        ? cur.words.length - fragLen
        : Math.floor(rng() * Math.max(1, cur.words.length - fragLen));
      let fragText = cur.words.slice(startIdx, startIdx + fragLen).join(' ');

      // Expand snippet if another surah in scope shares the exact same words
      let isUniqueToSurah = !ayahPool.some(
        (other) => other.surah !== cur.surah && other.text.includes(fragText),
      );
      if (!isUniqueToSurah && cur.words.length >= 5) {
        fragLen = Math.min(4, cur.words.length - 1);
        startIdx = useTail
          ? cur.words.length - fragLen
          : Math.min(startIdx, Math.max(0, cur.words.length - fragLen));
        fragText = cur.words.slice(startIdx, startIdx + fragLen).join(' ');
        isUniqueToSurah = !ayahPool.some(
          (other) => other.surah !== cur.surah && other.text.includes(fragText),
        );
      }
      if (!isUniqueToSurah) continue;

      const hasPrefixCut = startIdx > 0;
      const hasSuffixCut = startIdx + fragLen < cur.words.length;
      const formattedFragment = `${hasPrefixCut ? '… ' : ''}${fragText}${hasSuffixCut ? ' …' : ''}`;
      const distractors = pickRandomDistinct(distractorPool, 3, (s) => s.no === cur.surah, rng);
      if (distractors.length < 3) continue;

      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: useTail
          ? 'Akhir ayat berikut terdapat pada surat apa?'
          : 'Potongan kata berikut berasal dari surat apa?',
        arabicPrompt: formattedFragment,
        revealAudioOnlyAfterPick: true,
        answerInfo: `QS. ${correctMeta.id} ayat ${cur.ayah}: "${cur.text}"`,
        options: shuffleWithRng(
          [
            {
              id: String(correctMeta.no),
              label: `${correctMeta.id}`,
              subLabel: `${correctMeta.arShort} · ${correctMeta.arti}`,
              isCorrect: true,
            },
            ...distractors.map((d) => ({
              id: String(d.no),
              label: `${d.id}`,
              subLabel: `${d.arShort} · ${d.arti}`,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'surat') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => a.words.length >= 2),
      rng,
    );
    const scopeSurahIds = [...new Set(ayahPool.map((a) => a.surah))];
    const distractorPool =
      scopeSurahIds.length >= 4 ? SURAHS.filter((s) => scopeSurahIds.includes(s.no)) : SURAHS;

    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const correctMeta = SURAHS[cur.surah - 1];
      if (!correctMeta) continue;

      const distractors = pickRandomDistinct(distractorPool, 3, (s) => s.no === cur.surah, rng);
      if (distractors.length < 3) continue;

      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: 'Ayat berikut terdapat pada surat apa?',
        arabicPrompt: cur.text,
        hintTranslation: cur.translation,
        answerInfo: `Ini adalah QS. ${correctMeta.id} (${correctMeta.arti}) ayat ${cur.ayah}.`,
        options: shuffleWithRng(
          [
            {
              id: String(correctMeta.no),
              label: `${correctMeta.id}`,
              subLabel: `${correctMeta.arShort} · ${correctMeta.arti}`,
              isCorrect: true,
            },
            ...distractors.map((d) => ({
              id: String(d.no),
              label: `${d.id}`,
              subLabel: `${d.arShort} · ${d.arti}`,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  } else if (gameId === 'arti') {
    const candidates = shuffleWithRng(
      ayahPool.filter((a) => Boolean(a.translation)),
      rng,
    );
    for (const cur of candidates) {
      if (qs.length >= totalRounds) break;
      const distractors = pickRandomDistinct(
        candidates,
        3,
        (item) => item.key === cur.key || item.translation === cur.translation,
        rng,
      );
      if (distractors.length < 3) continue;
      const surahName = SURAHS[cur.surah - 1]?.id ?? `Surat ${cur.surah}`;

      qs.push({
        surah: cur.surah,
        ayah: cur.ayah,
        promptLabel: `QS. ${surahName} : Ayat ${cur.ayah} — Apa artinya?`,
        arabicPrompt: cur.text,
        answerInfo: `QS. ${surahName} ayat ${cur.ayah}: "${cur.translation}"`,
        options: shuffleWithRng(
          [
            { id: cur.key, label: cur.translation, isCorrect: true },
            ...distractors.map((d) => ({
              id: d.key,
              label: d.translation,
              isCorrect: false,
            })),
          ],
          rng,
        ),
      });
    }
  }

  return qs;
}

export function generateMixedQuizQuestions(
  ayahPool: AyahEntry[],
  totalRounds: number,
  seed?: number,
): QuizQuestion[] {
  const rng = typeof seed === 'number' ? createSeededRng(seed) : Math.random;
  const buckets = new Map<MiniGameId, QuizQuestion[]>();
  const perKindTarget = Math.max(2, Math.ceil(totalRounds / MINI_GAME_IDS.length) + 1);

  for (const gid of MINI_GAME_IDS) {
    const generated = generateQuizQuestionsFromPool(
      ayahPool,
      gid,
      perKindTarget,
      typeof seed === 'number' ? seed + gid.length * 97 : undefined,
    ).map((q) => ({ ...q, questionKind: gid }));
    buckets.set(gid, generated);
  }

  const combined: QuizQuestion[] = [];
  const rotatedKinds = shuffleWithRng([...MINI_GAME_IDS], rng);
  let cursor = 0;
  let guard = 0;
  while (combined.length < totalRounds && guard < 200) {
    guard++;
    const kind = rotatedKinds[cursor % rotatedKinds.length];
    cursor++;
    const arr = buckets.get(kind);
    if (arr && arr.length > 0) {
      const nextQ = arr.shift();
      if (nextQ) combined.push(nextQ);
    }
    if (cursor % rotatedKinds.length === 0) {
      const anyLeft = rotatedKinds.some((k) => (buckets.get(k)?.length ?? 0) > 0);
      if (!anyLeft) break;
    }
  }

  return shuffleWithRng(combined, rng).slice(0, totalRounds);
}

export function computeQuestionDurationSeconds(
  q: QuizQuestion,
  level: MiniGameLevel,
): number | null {
  if (level === 1) return null;

  const promptWords = `${q.arabicPrompt} ${q.arabicAfter ?? ''}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const avgOptWords =
    q.options.reduce((acc, opt) => {
      const wCount = `${opt.label} ${opt.subLabel ?? ''}`.trim().split(/\s+/).filter(Boolean).length;
      return acc + wCount;
    }, 0) / Math.max(1, q.options.length);

  if (level === 2) {
    const raw = 11 + Math.round(promptWords * 0.42 + avgOptWords * 0.65);
    return Math.max(15, Math.min(32, raw));
  }

  const raw = 7 + Math.round(promptWords * 0.28 + avgOptWords * 0.42);
  return Math.max(9, Math.min(22, raw));
}

export function formatScopeLabel(scope: string): string {
  if (scope === 'juz30') return "Juz 30 ('Amma)";
  if (scope === 'juz1_5') return 'Juz 1–5';
  if (scope === 'all') return 'Semua Juz';
  if (scope.startsWith('juz:')) return `Juz ${scope.slice(4)}`;
  return scope;
}
