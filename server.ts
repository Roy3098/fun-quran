import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SurahMeta {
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

const surahs: SurahMeta[] = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'src/data/surahs.json'), 'utf8'),
);

const surahCache = new Map<number, unknown>();
const ayahTafsirCache = new Map<string, Record<string, string>>();
const spa5kCache = new Map<string, Array<{ ayah?: number; surah?: number; text: string }>>();

function decodeEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function cleanArticleHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/gi, '')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/li>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchSpa5k(slug: string, surah: number) {
  const key = `${slug}:${surah}`;
  if (spa5kCache.has(key)) return spa5kCache.get(key)!;
  try {
    const res = await fetch(
      `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${slug}/${surah}.json`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ ayah?: number; surah?: number; text: string }>;
    const normalized = Array.isArray(data) ? data : [];
    spa5kCache.set(key, normalized);
    return normalized;
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.get('/api/surah/:surah', async (req, res) => {
    const surah = Number(req.params.surah);
    if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
      res.status(400).json({ error: 'Nomor surat tidak valid (1-114).' });
      return;
    }

    if (surahCache.has(surah)) {
      res.json(surahCache.get(surah));
      return;
    }

    try {
      const upstream = await fetch(`https://equran.id/api/v2/surat/${surah}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Gagal memuat data surat.' });
        return;
      }
      const json = (await upstream.json()) as { data?: unknown };
      if (!json.data) {
        res.status(502).json({ error: 'Format data surat tidak sesuai.' });
        return;
      }
      surahCache.set(surah, json.data);
      res.json(json.data);
    } catch {
      res.status(504).json({ error: 'Koneksi ke sumber data Al-Qur’an melebihi batas waktu.' });
    }
  });

  app.get('/api/tafsir/:surah/:ayat', async (req, res) => {
    const surah = Number(req.params.surah);
    const ayat = Number(req.params.ayat);
    const meta = surahs[surah - 1];
    if (!meta || !Number.isInteger(ayat) || ayat < 1 || ayat > meta.ayat) {
      res.status(400).json({ error: 'Nomor surat atau ayat tidak valid.' });
      return;
    }

    const cacheKey = `${surah}:${ayat}`;
    if (ayahTafsirCache.has(cacheKey)) {
      res.json({ surah, ayat, tafsirs: ayahTafsirCache.get(cacheKey) });
      return;
    }

    const tafsirs: Record<string, string> = {};

    try {
      const url = `https://qurano.com/id/${meta.quranoSlug}/ayat-${ayat}/`;
      const htmlRes = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AyatCeria/1.0)' },
        signal: AbortSignal.timeout(10000),
      });
      if (htmlRes.ok) {
        const html = await htmlRes.text();
        for (const match of html.matchAll(/<article[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/gi)) {
          const id = match[1];
          if (id === 'kemenag' || id === 'kemenag_ringkas' || id === 'quraish_shihab') {
            continue;
          }
          const text = cleanArticleHtml(match[2]);
          if (text) {
            tafsirs[id] = text;
          }
        }
      }
    } catch {
      // Fallback handlers below will fill available Indonesian tafsirs
    }

    // Enrich with Indonesian Al-Mukhtasar, As-Sa'di, and Al-Jalalain from spa5k CDN if missing
    const [mokhtasarList, saadiList, jalalainList] = await Promise.all([
      fetchSpa5k('indonesian-mokhtasar', surah),
      !tafsirs.saadi || /^please check ayah/i.test(tafsirs.saadi)
        ? fetchSpa5k('id-tafsir-as-saadi', surah)
        : Promise.resolve([]),
      !tafsirs.jalalain ? fetchSpa5k('in-tafsir-jalalayn', surah) : Promise.resolve([]),
    ]);

    const mokhItem = mokhtasarList.find((x) => x.ayah === ayat) ?? mokhtasarList[ayat - 1];
    if (mokhItem?.text) {
      tafsirs.al_mukhtasar = mokhItem.text.trim();
    }

    if (saadiList.length > 0) {
      const saadiItem = saadiList.find((x) => x.ayah === ayat) ?? saadiList[ayat - 1] ?? saadiList[0];
      if (saadiItem?.text) {
        tafsirs.saadi = saadiItem.text.trim();
      }
    }

    if (!tafsirs.jalalain && jalalainList.length > 0) {
      const jalItem = jalalainList.find((x) => x.ayah === ayat) ?? jalalainList[ayat - 1];
      if (jalItem?.text) {
        tafsirs.jalalain = jalItem.text.trim();
      }
    }

    if (Object.keys(tafsirs).length > 0) {
      ayahTafsirCache.set(cacheKey, tafsirs);
    }

    res.json({ surah, ayat, tafsirs });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Fun Qur'an server running on http://localhost:${PORT}`);
  });
}

startServer();
