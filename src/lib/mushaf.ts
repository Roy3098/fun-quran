import surahsData from '../data/surahs.json';
import type {
  MushafLineTuple,
  MushafUnit,
  PageAyahRef,
  SurahMeta,
  TafsirEdition,
  UnitAyahGroup,
  UnitLayoutItem,
  WordLocation,
} from '../types/quran';

export const SURAHS: SurahMeta[] = surahsData as SurahMeta[];

export const TAFSIR_EDITIONS: TafsirEdition[] = [
  {
    id: 'ibnu_katsir',
    name: 'Tafsir Ibnu Katsir',
    shortName: 'Ibnu Katsir',
    author: 'Al-Hafizh Ibnu Katsir',
    description: 'Tafsir klasik bil-ma’tsur dengan rujukan hadis dan riwayat sahabat (Default).',
  },
  {
    id: 'jalalain',
    name: 'Tafsir Al-Jalalain',
    shortName: 'Al-Jalalain',
    author: 'Imam Al-Mahalli & As-Suyuthi',
    description: 'Tafsir klasik padat yang membahas kosakata dan makna pokok ayat.',
  },
  {
    id: 'saadi',
    name: 'Tafsir As-Sa’di',
    shortName: 'As-Sa’di',
    author: 'Syaikh Abdurrahman As-Sa’di',
    description: 'Tafsir bernas yang menekankan tadabur dan hikmah praktis ayat.',
  },
  {
    id: 'al_mukhtasar',
    name: 'Tafsir Al-Mukhtasar',
    shortName: 'Al-Mukhtasar',
    author: 'Markaz Tafsir Riyadh',
    description: 'Penjelasan singkat dan jelas setiap ayat dalam Bahasa Indonesia.',
  },
];

interface RawMushafJson {
  PG: Array<[number, number] | null>;
  J: Array<[number, number]>;
  B: string;
  PD: Array<{ s: number[]; L: MushafLineTuple[] } | null>;
}

export interface MushafIndex {
  basmalah: string;
  juzStarts: Array<[number, number]>;
  translations: string[][];
  units: Record<number, MushafUnit>;
  allIds: number[];
  juzLevels: Record<number, number[]>;
  surahSegments: Record<number, number[]>;
  surahPages: Record<number, number[]>;
  surahAyahCount: Record<number, number>;
  surahFirstJuz: Record<number, number>;
}

let cachedIndex: MushafIndex | null = null;
let loadPromise: Promise<MushafIndex> | null = null;

export async function loadMushafIndex(): Promise<MushafIndex> {
  if (cachedIndex) return cachedIndex;
  if (loadPromise) return loadPromise;

  loadPromise = Promise.all([
    fetch('/data/mushaf.json').then((res) => {
      if (!res.ok) throw new Error('Gagal memuat data mushaf');
      return res.json() as Promise<RawMushafJson>;
    }),
    fetch('/data/translations.json').then((res) => {
      if (!res.ok) throw new Error('Gagal memuat data terjemahan');
      return res.json() as Promise<string[][]>;
    }),
  ]).then(([raw, translations]) => {
    const { PG, J, B, PD } = raw;
    const units: Record<number, MushafUnit> = {};
    const juzStarts = J;
    const allIds: number[] = [];
    const juzLevels: Record<number, number[]> = {};
    const surahPages: Record<number, number[]> = {};
    const surahSegments: Record<number, number[]> = {};
    const surahAyahCount: Record<number, number> = {};
    const surahFirstJuz: Record<number, number> = {};

    for (let s = 1; s <= 114; s++) {
      surahPages[s] = [];
      surahSegments[s] = [];
    }

    const pageOf = (s: number, a: number): number => {
      let r = 1;
      for (let p = 1; p <= 604; p++) {
        const entry = PG[p];
        if (!entry) continue;
        if (entry[0] < s || (entry[0] === s && entry[1] <= a)) {
          r = p;
        } else {
          break;
        }
      }
      return r;
    };

    const juzPages: Array<[number, number]> = [];
    for (let j = 1; j <= 30; j++) {
      const start = pageOf(J[j - 1][0], J[j - 1][1]);
      const end = j < 30 ? pageOf(J[j][0], J[j][1]) - 1 : 604;
      juzPages[j] = [start, end];
    }

    const wordsFromLines = (lines: MushafLineTuple[]): string[] =>
      lines.flatMap((l) =>
        l[0] === 2 ? (l.slice(3).filter((x) => typeof x === 'string') as string[]) : [],
      );

    for (let p = 1; p < 582; p++) {
      const page = PD[p];
      if (!page) continue;
      units[p] = {
        id: p,
        k: 'p',
        s: page.s,
        L: page.L,
        pg: [p],
        hl: `hal ${p}`,
        t: `hal ${p}`,
        j: 1,
        W: wordsFromLines(page.L),
      };
    }

    let curUnit: MushafUnit | null = null;
    for (let p = 582; p <= 604; p++) {
      const page = PD[p];
      if (!page) continue;
      for (const l of page.L) {
        if (l[0] === 0) {
          const id = 1000 + l[1];
          curUnit = {
            id,
            k: 's',
            no: l[1],
            s: [l[1]],
            L: [],
            pg: [],
            hl: '',
            t: `Surat ${SURAHS[l[1] - 1]?.id ?? ''}`,
            j: 30,
            W: [],
          };
          units[id] = curUnit;
        }
        if (curUnit) {
          if (curUnit.pg![curUnit.pg!.length - 1] !== p) {
            curUnit.pg!.push(p);
            if (curUnit.pg!.length > 1) {
              curUnit.L.push([3, p]);
            }
          }
          curUnit.L.push(l);
        }
      }
    }

    for (let s = 78; s <= 114; s++) {
      const u = units[1000 + s];
      if (!u) continue;
      const pgs = u.pg ?? [];
      u.hl = pgs.length > 1 ? `hal ${pgs[0]}–${pgs[pgs.length - 1]}` : `hal ${pgs[0]}`;
      u.t = `Surat ${SURAHS[s - 1]?.id ?? ''}`;
      u.W = wordsFromLines(u.L);
    }

    for (let j = 1; j <= 30; j++) {
      juzLevels[j] = [];
      if (j < 30) {
        for (let p = juzPages[j][0]; p <= juzPages[j][1]; p++) {
          juzLevels[j].push(p);
        }
      } else {
        for (let s = 78; s <= 114; s++) {
          juzLevels[j].push(1000 + s);
        }
      }

      for (const id of juzLevels[j]) {
        allIds.push(id);
        const u = units[id];
        if (!u) continue;
        u.j = j;
        u.s.forEach((s) => surahPages[s].push(id));
      }
    }

    const blocks: Record<string, MushafLineTuple[]> = {};
    let activeSurah = 1;
    for (let p = 1; p < 582; p++) {
      const page = PD[p];
      if (!page) continue;
      for (const l of page.L) {
        if (l[0] === 0) activeSurah = l[1];
        const key = `${activeSurah}_${p}`;
        (blocks[key] = blocks[key] ?? []).push(l);
      }
    }

    for (let s = 1; s <= 114; s++) {
      if (s >= 78) {
        surahSegments[s] = [1000 + s];
      } else {
        let segIdx = 0;
        for (let p = 1; p < 582; p++) {
          const L = blocks[`${s}_${p}`];
          if (!L) continue;
          if (L.length === PD[p]!.L.length) {
            surahSegments[s].push(p);
          } else {
            const id = 200000 + s * 100 + ++segIdx;
            units[id] = {
              id,
              k: 'c',
              s: [s],
              L,
              pg: [p],
              hl: `hal ${p}`,
              t: `${SURAHS[s - 1]?.id ?? ''} · hal ${p}`,
              j: units[p]?.j ?? 1,
              W: wordsFromLines(L),
            };
            surahSegments[s].push(id);
          }
        }
      }

      surahAyahCount[s] = SURAHS[s - 1]?.ayat ?? 0;
      const firstId = surahSegments[s][0];
      surahFirstJuz[s] = units[firstId]?.j ?? 1;
    }

    cachedIndex = {
      basmalah: B,
      juzStarts,
      translations,
      units,
      allIds,
      juzLevels,
      surahSegments,
      surahPages,
      surahAyahCount,
      surahFirstJuz,
    };
    return cachedIndex;
  });

  return loadPromise;
}

export function extractUnitAyahGroups(unit: MushafUnit): {
  groups: UnitAyahGroup[];
  items: UnitLayoutItem[];
} {
  let cs = unit.s[0] ?? 1;
  let cur: string[] = [];
  const groups: UnitAyahGroup[] = [];
  const items: UnitLayoutItem[] = [];

  for (const l of unit.L) {
    if (l[0] === 0) {
      cs = l[1];
      items.push({ type: 'banner', surah: cs });
    } else if (l[0] === 1) {
      items.push({ type: 'basmalah' });
    } else if (l[0] === 2) {
      for (const tok of l.slice(3)) {
        if (typeof tok === 'number') {
          groups.push({ surah: cs, ayah: tok, words: cur });
          items.push({ type: 'group', groupIndex: groups.length - 1 });
          cur = [];
        } else {
          cur.push(tok);
        }
      }
    }
  }
  if (cur.length > 0) {
    groups.push({ surah: cs, ayah: 0, words: cur });
    items.push({ type: 'group', groupIndex: groups.length - 1 });
  }
  return { groups, items };
}

export function getTranslationWordsForUnit(unit: MushafUnit, translations: string[][]): string[] {
  const { groups } = extractUnitAyahGroups(unit);
  return groups
    .filter((g) => g.ayah > 0)
    .flatMap((g) => {
      const text = translations[g.surah - 1]?.[g.ayah - 1] ?? '';
      return text ? text.split(' ').filter(Boolean) : [];
    });
}

export function analyzeUnitWords(unit: MushafUnit): {
  wordLocations: WordLocation[];
  ayahRefs: PageAyahRef[];
} {
  let currentSurah = unit.s[0] ?? 1;
  let currentGroup = 0;
  let wordIndex = 0;

  const rawWords: Array<{ wordIndex: number; text: string; surah: number; group: number }> = [];
  const groupToSurahAyah = new Map<number, { surah: number; ayah: number }>();

  for (const line of unit.L) {
    if (line[0] === 0) {
      currentSurah = line[1];
    } else if (line[0] === 2) {
      for (const token of line.slice(3)) {
        if (typeof token === 'number') {
          groupToSurahAyah.set(currentGroup, { surah: currentSurah, ayah: token });
          currentGroup++;
        } else {
          rawWords.push({
            wordIndex,
            text: token,
            surah: currentSurah,
            group: currentGroup,
          });
          wordIndex++;
        }
      }
    }
  }

  const inferredGroup = new Map<number, { surah: number; ayah: number }>();
  let lastSurah = unit.s[0] ?? 1;
  let lastAyah = 0;

  const maxGroup = currentGroup;
  for (let g = 0; g <= maxGroup; g++) {
    const known = groupToSurahAyah.get(g);
    if (known) {
      inferredGroup.set(g, known);
      lastSurah = known.surah;
      lastAyah = known.ayah;
    } else {
      const wordsInG = rawWords.filter((w) => w.group === g);
      if (wordsInG.length > 0) {
        const s = wordsInG[0].surah;
        const nextAyah = s === lastSurah ? lastAyah + 1 : 1;
        inferredGroup.set(g, { surah: s, ayah: nextAyah });
      }
    }
  }

  const wordLocations: WordLocation[] = rawWords.map((w) => {
    const resolved = inferredGroup.get(w.group) ?? { surah: w.surah, ayah: 1 };
    return {
      wordIndex: w.wordIndex,
      text: w.text,
      surah: resolved.surah,
      ayah: resolved.ayah,
      ayahGroup: w.group,
    };
  });

  const ayahRefs: PageAyahRef[] = [];
  const seen = new Set<string>();
  for (const w of wordLocations) {
    const key = `${w.surah}:${w.ayah}:${w.ayahGroup}`;
    if (!seen.has(key)) {
      seen.add(key);
      const surahName = SURAHS[w.surah - 1]?.id ?? `Surat ${w.surah}`;
      ayahRefs.push({
        surah: w.surah,
        ayah: w.ayah,
        groupIndex: w.ayahGroup,
        label: `QS. ${surahName} : ${w.ayah}`,
      });
    }
  }

  return { wordLocations, ayahRefs };
}

export function getNeighborUnit(
  idx: MushafIndex,
  unitId: number,
  delta: number,
  surahScope = 0,
): number {
  const list = surahScope ? idx.surahSegments[surahScope] ?? idx.allIds : idx.allIds;
  const pos = list.indexOf(unitId);
  if (pos < 0) return 0;
  return list[pos + delta] ?? 0;
}

export function getLocalArabicForPageAyahs(
  idx: MushafIndex,
  unitId: number,
  ayahRefs: PageAyahRef[],
): Record<string, string> {
  const targetKeys = new Set(ayahRefs.map((ref) => `${ref.surah}:${ref.ayah}`));
  const wordsByKey = new Map<string, string[]>();

  for (const candidateId of [unitId - 1, unitId, unitId + 1]) {
    const candidateUnit = idx.units[candidateId];
    if (!candidateUnit) continue;
    const { wordLocations } = analyzeUnitWords(candidateUnit);
    for (const w of wordLocations) {
      const key = `${w.surah}:${w.ayah}`;
      if (!targetKeys.has(key)) continue;
      let list = wordsByKey.get(key);
      if (!list) {
        list = [];
        wordsByKey.set(key, list);
      }
      list.push(w.text);
    }
  }

  const result: Record<string, string> = {};
  for (const [key, words] of wordsByKey.entries()) {
    if (words.length > 0) {
      result[key] = words.join(' ');
    }
  }
  return result;
}

