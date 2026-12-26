import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanStr(val: unknown, maxLen = 160): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

interface LrcLibTrack {
  trackName?: string;
  artistName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  duration?: number;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function slugifyParoles(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchFromParolesNet(
  artist: string,
  title: string
): Promise<{ plainLyrics: string; providerLabel: string } | null> {
  const aSlug = slugifyParoles(artist);
  const tSlug = slugifyParoles(title);
  if (!aSlug || !tSlug) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://www.paroles.net/${aSlug}/paroles-${tSlug}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MusicalApp/1.0)' },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(
      /<h2[^>]*>Paroles de la chanson[\s\S]*?<\/h2>\s*<div>([\s\S]*?)<\/div>/i
    );
    if (!match?.[1]) return null;

    const cleaned = decodeHtmlEntities(
      match[1]
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
    )
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .join('\n');

    if (cleaned.split('\n').length < 4) return null;
    return { plainLyrics: cleaned, providerLabel: 'Paroles.net' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromLrcLib(
  title: string,
  artist: string,
  album: string,
  duration: number
): Promise<{ syncedLyrics?: string; plainLyrics?: string; providerLabel: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const exactParams = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    if (album) exactParams.set('album_name', album);
    if (duration > 10) exactParams.set('duration', String(Math.round(duration)));

    const exactRes = await fetch(`https://lrclib.net/api/get?${exactParams.toString()}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'MusicalApp/1.0' },
    });
    clearTimeout(timer);

    if (exactRes.ok) {
      const data = (await exactRes.json()) as LrcLibTrack;
      if (data.syncedLyrics || data.plainLyrics) {
        return {
          syncedLyrics: data.syncedLyrics || undefined,
          plainLyrics: data.plainLyrics || undefined,
          providerLabel: 'LRCLIB',
        };
      }
    }

    const searchController = new AbortController();
    const searchTimer = setTimeout(() => searchController.abort(), 5000);
    const query = `${artist} ${title}`.trim();
    const searchRes = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
      {
        signal: searchController.signal,
        headers: { 'User-Agent': 'MusicalApp/1.0' },
      }
    );
    clearTimeout(searchTimer);

    if (searchRes.ok) {
      const list = (await searchRes.json()) as LrcLibTrack[];
      const withSynced = list.find((item) => item.syncedLyrics && item.syncedLyrics.trim().length > 0);
      if (withSynced?.syncedLyrics) {
        return {
          syncedLyrics: withSynced.syncedLyrics,
          providerLabel: 'LRCLIB',
        };
      }
      const withPlain = list.find((item) => item.plainLyrics && item.plainLyrics.trim().length > 0);
      if (withPlain?.plainLyrics) {
        return {
          plainLyrics: withPlain.plainLyrics,
          providerLabel: 'LRCLIB',
        };
      }
    }
  } catch {
    // Fall through to secondary providers
  }

  // Resolve canonical artist/title from Deezer suggest catalog when helpful
  let resolvedArtist = artist;
  let resolvedTitle = title;
  if (!artist || title.includes('-')) {
    try {
      const sugCtrl = new AbortController();
      const sugTimer = setTimeout(() => sugCtrl.abort(), 4500);
      const sugRes = await fetch(
        `https://api.lyrics.ovh/suggest/${encodeURIComponent(`${artist} ${title}`.trim())}`,
        { signal: sugCtrl.signal }
      );
      clearTimeout(sugTimer);
      if (sugRes.ok) {
        const sugData = (await sugRes.json()) as {
          data?: Array<{ title?: string; artist?: { name?: string } }>;
        };
        const first = sugData.data?.[0];
        if (first?.artist?.name && first.title) {
          resolvedArtist = first.artist.name;
          resolvedTitle = first.title;
        }
      }
    } catch {
      // Ignore suggest error
    }
  }

  // Fallback to lyrics.ovh
  if (resolvedArtist && resolvedTitle) {
    try {
      const ovhController = new AbortController();
      const ovhTimer = setTimeout(() => ovhController.abort(), 5000);
      const ovhRes = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(resolvedArtist)}/${encodeURIComponent(resolvedTitle)}`,
        { signal: ovhController.signal }
      );
      clearTimeout(ovhTimer);
      if (ovhRes.ok) {
        const ovhData = (await ovhRes.json()) as { lyrics?: string };
        const text = ovhData.lyrics?.replace(/^paroles de la chanson[^\n]*\n+/i, '').trim();
        if (text) {
          return { plainLyrics: text, providerLabel: 'Lyrics.ovh' };
        }
      }
    } catch {
      // Fall through to Paroles.net
    }

    // Fallback to Paroles.net (great French & francophone coverage)
    const parolesHit = await fetchFromParolesNet(resolvedArtist, resolvedTitle);
    if (parolesHit) return parolesHit;
  }

  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiReady: Boolean(getGeminiClient()) });
  });

  app.post('/api/lyrics/search', async (req, res) => {
    try {
      const title = cleanStr(req.body?.title, 120);
      const artist = cleanStr(req.body?.artist, 120);
      const album = cleanStr(req.body?.album, 120);
      const genre = cleanStr(req.body?.genre, 60) || 'Ambient';
      const mood = cleanStr(req.body?.mood, 40) || 'calme';
      const duration = Math.max(30, Math.min(900, Number(req.body?.duration) || 180));
      const bpm = Math.max(50, Math.min(200, Number(req.body?.bpm) || 84));
      const allowGenerate = Boolean(req.body?.allowGenerate);

      if (!title) {
        res.status(400).json({ error: 'Titre de piste manquant.' });
        return;
      }

      // 1. Try real online synced lyrics database (LRCLIB)
      const online = await fetchFromLrcLib(title, artist, album, duration);
      if (online) {
        res.json({
          found: true,
          source: 'online',
          providerLabel: online.providerLabel,
          syncedLyrics: online.syncedLyrics ?? null,
          plainLyrics: online.plainLyrics ?? null,
        });
        return;
      }

      // 2. If not found online and generation is requested, use Gemini on server
      if (!allowGenerate) {
        res.status(404).json({
          error: 'Aucune parole synchronisée trouvée en ligne pour ce titre.',
          code: 'NOT_FOUND',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Service en ligne non configuré. Utilisez le mode hors ligne embarqué.',
          code: 'GEMINI_UNAVAILABLE',
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Tu es un parolier poétique francophone spécialisé dans les textes doux et synchronisés au rythme musical. Réponds uniquement en JSON valide.',
        input: `Compose 12 à 16 vers originaux en français pour accompagner ce morceau instrumental ou atmosphérique :\nTitre : ${title}\nArtiste : ${artist || 'Inconnu'}\nGenre : ${genre}\nAmbiance : ${mood}\nTempo : ${bpm} BPM\nDurée : ${Math.round(duration)} secondes.\nDistribue les timestamps (en secondes, croissants entre 0 et ${Math.max(20, Math.round(duration) - 10)}) de façon régulière selon le tempo. Ajoute éventuellement un court libellé de section (Intro, Couplet, Refrain, Pont, Outro) sur la première ligne de chaque bloc.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              lines: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    time: { type: 'number' },
                    text: { type: 'string' },
                    section: { type: 'string' },
                  },
                  required: ['time', 'text'],
                },
              },
            },
            required: ['lines'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as {
        lines?: Array<{ time: number; text: string; section?: string }>;
      };

      const validLines = (parsed.lines ?? [])
        .filter((l) => typeof l.text === 'string' && l.text.trim().length > 0)
        .map((l) => ({
          time: Math.max(0, Number(Number(l.time || 0).toFixed(2))),
          text: l.text.trim().slice(0, 140),
          ...(l.section ? { section: l.section.trim().slice(0, 24) } : {}),
        }))
        .sort((a, b) => a.time - b.time);

      if (validLines.length === 0) {
        res.status(502).json({ error: 'Réponse de paroles vide.' });
        return;
      }

      res.json({
        found: true,
        source: 'online',
        providerLabel: 'Recherche & synthèse en ligne',
        lines: validLines,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lors de la recherche des paroles.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/smart-playlist', async (req, res) => {
    try {
      const prompt = cleanStr(req.body?.prompt, 240);
      const tracks = Array.isArray(req.body?.tracks) ? req.body.tracks.slice(0, 80) : [];
      if (!prompt || tracks.length === 0) {
        res.status(400).json({ error: 'Consigne ou bibliothèque vide.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Service en ligne non disponible. Utilisez la création locale.',
          code: 'GEMINI_UNAVAILABLE',
        });
        return;
      }

      const compactCatalog = tracks.map((t: Record<string, unknown>) => ({
        id: cleanStr(t.id, 80),
        title: cleanStr(t.title, 100),
        artist: cleanStr(t.artist, 100),
        genre: cleanStr(t.genre, 50),
        mood: cleanStr(t.mood, 40),
        bpm: Number(t.bpm) || 84,
      }));

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Tu composes des playlists cohérentes en français. Retourne uniquement des IDs présents dans le catalogue fourni.',
        input: `Consigne d’écoute : "${prompt}"\nCatalogue :\n${JSON.stringify(compactCatalog)}\nPropose un titre court et sobre (max 4 mots), une courte description (max 10 mots) et la liste ordonnée des IDs pertinents (2 à 6 titres).`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              trackIds: { type: 'array', items: { type: 'string' } },
            },
            required: ['name', 'description', 'trackIds'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        name?: string;
        description?: string;
        trackIds?: string[];
      };
      const validIds = new Set(compactCatalog.map((c: { id: string }) => c.id));
      const trackIds = (parsed.trackIds ?? []).filter((id) => validIds.has(id));

      if (trackIds.length === 0) {
        res.status(422).json({ error: 'Aucun titre correspondant retourné.' });
        return;
      }

      res.json({
        name: cleanStr(parsed.name, 48) || 'Mix intelligent',
        description: cleanStr(parsed.description, 100) || 'Sélection ordonnée automatiquement',
        trackIds,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lors de la création de playlist.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/artwork/suggest', async (req, res) => {
    try {
      const title = cleanStr(req.body?.title, 120);
      const artist = cleanStr(req.body?.artist, 120);
      if (!title) {
        res.status(400).json({ error: 'Titre manquant.' });
        return;
      }
      const query = encodeURIComponent(`${artist} ${title}`.trim());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(
        `https://itunes.apple.com/search?term=${query}&media=music&limit=1`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!response.ok) {
        res.status(404).json({ artworkUrl: null });
        return;
      }
      const data = (await response.json()) as {
        results?: Array<{ artworkUrl100?: string; collectionName?: string }>;
      };
      const first = data.results?.[0];
      const artworkUrl = first?.artworkUrl100
        ? first.artworkUrl100.replace('100x100bb', '600x600bb')
        : null;
      res.json({
        artworkUrl,
        album: first?.collectionName || null,
      });
    } catch {
      res.status(404).json({ artworkUrl: null });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tucana Music server listening on http://localhost:${PORT}`);
  });
}

void startServer();
