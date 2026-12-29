import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const PORT = Number(process.env.PORT || 3000);
const BOOTSTRAP_ADMIN_EMAIL = 'msulistiawan30@admin.smk.belajar.id';

// Ultra-fast primary model + fallback model for responsive free-tier AI
const PRIMARY_FAST_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-helium';

const ALLOWED_ORIGINS = new Set(
  [
    'https://msulistiawan30-spec.github.io',
    ...(process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(',') : []),
  ]
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean)
);

// Load Firebase project config safely on server
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};
const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID =
  firebaseConfig.firestoreDatabaseId || 'ai-studio-63f7bb49-9ea6-4c17-821b-8b24e87727c0';

// Google public JWKS for verifying Firebase ID tokens cryptographically (zero IAM required)
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

// Shared server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AuthedRequest extends Request {
  verifiedEmail?: string;
}

// In-memory short cache (60s) of active verified emails to avoid extra Firestore REST latency on rapid AI clicks
const activeUserCache = new Map<string, number>();
const CACHE_TTL_MS = 60_000;

async function verifyActiveUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token autentikasi kosong.' });
      return;
    }

    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
    const emailVerified = payload.email_verified === true;

    if (!email || !emailVerified) {
      res.status(403).json({ error: 'Email akun Google belum terverifikasi.' });
      return;
    }

    // Bootstrap admin is always allowed
    if (email === BOOTSTRAP_ADMIN_EMAIL) {
      req.verifiedEmail = email;
      next();
      return;
    }

    // Fast path if verified active within last 60s
    const cachedUntil = activeUserCache.get(email);
    if (cachedUntil && cachedUntil > Date.now()) {
      req.verifiedEmail = email;
      next();
      return;
    }

    // Verify active status directly against Firestore REST API using caller's own ID token
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      PROJECT_ID
    )}/databases/${encodeURIComponent(DATABASE_ID)}/documents/users/${encodeURIComponent(
      email
    )}`;

    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (!fsRes.ok) {
      res.status(403).json({ error: 'Akun belum terdaftar, hubungi administrator.' });
      return;
    }

    const docJson = (await fsRes.json()) as {
      fields?: { status?: { stringValue?: string } };
    };
    const status = docJson.fields?.status?.stringValue;
    if (status !== 'active') {
      activeUserCache.delete(email);
      res.status(403).json({ error: 'Akun Anda tidak aktif, hubungi administrator.' });
      return;
    }

    activeUserCache.set(email, Date.now() + CACHE_TTL_MS);
    req.verifiedEmail = email;
    next();
  } catch (err) {
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Sesi login tidak valid. Silakan masuk ulang.' });
  }
}

async function runFastInteraction(
  params: Omit<Parameters<typeof ai.interactions.create>[0], 'model' | 'store' | 'generation_config'>
): Promise<string> {
  const attempt = async (model: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          ...params,
          model,
          stream: false,
          store: false,
          generation_config: { thinking_level: 'minimal' },
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () =>
            reject(new Error('AI_TIMEOUT'))
          );
        }),
      ]);
      return interaction.output_text?.trim() || '';
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt(PRIMARY_FAST_MODEL);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Do not retry on quota exhaustion so user immediately gets clear feedback
    if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
      throw err;
    }
    console.warn(`Primary model ${PRIMARY_FAST_MODEL} failed (${msg}), falling back to ${FALLBACK_MODEL}`);
    return await attempt(FALLBACK_MODEL);
  }
}

function handleGeminiError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  console.error('Gemini API error:', message);
  if (
    message.includes('429') ||
    message.toLowerCase().includes('quota') ||
    message.includes('RESOURCE_EXHAUSTED')
  ) {
    res.status(429).json({
      code: 'QUOTA_EXCEEDED',
      error:
        'Kuota AI sementara habis. Anda tetap dapat mengisi kegiatan, output, tujuan, dan paragraf secara manual.',
    });
    return;
  }
  if (message.includes('AI_TIMEOUT')) {
    res.status(504).json({
      code: 'AI_TIMEOUT',
      error: 'Respons AI terlalu lama. Silakan coba lagi atau isi secara manual.',
    });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      code: 'API_KEY_MISSING',
      error: 'Layanan AI belum dikonfigurasi. Silakan isi data secara manual.',
    });
    return;
  }
  res.status(500).json({
    code: 'AI_ERROR',
    error: 'Gagal memproses permintaan AI. Silakan coba lagi atau isi secara manual.',
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Scoped CORS for static frontend (e.g., GitHub Pages) calling free backend API
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = (req.headers.origin || '').replace(/\/$/, '');
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Suggest BerAKHLAK activities (ultra-fast JSON)
  app.post('/api/ai/suggest-activities', verifyActiveUser, async (req: AuthedRequest, res: Response) => {
    try {
      const valueTitle = String(req.body?.valueTitle || '').slice(0, 80);
      const division = String(req.body?.division || '').slice(0, 160);
      const position = String(req.body?.position || '').slice(0, 120);
      const previousActivities = Array.isArray(req.body?.previousActivities)
        ? req.body.previousActivities
            .slice(0, 15)
            .map((s: unknown) => String(s).slice(0, 180))
        : [];

      if (!valueTitle || !division) {
        res.status(400).json({ error: 'Nilai BerAKHLAK dan bagian tugas wajib diisi.' });
        return;
      }

      const prevBlock =
        previousActivities.length > 0
          ? `Jangan ulang kegiatan bulan lalu:\n${previousActivities
              .map((t: string) => `- ${t}`)
              .join('\n')}`
          : '';

      const raw = await runFastInteraction({
        system_instruction:
          'Asisten SKP SMKN Dander. Beri tepat 4 saran kegiatan kerja harian yang realistis, formal, ringkas (maks. 14 kata/item). Jawab cepat JSON.',
        input: `Nilai: ${valueTitle}\nJabatan: ${position}\nBagian: ${division}\n${prevBlock}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const parsed = JSON.parse(raw || '{"suggestions":[]}') as {
        suggestions?: string[];
      };
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s) => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 5)
            .map((s) => s.trim())
        : [];

      res.json({ suggestions });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // 2. Generate Output (max 8 words) & Purpose (max 10 words) for ALL activities in one card
  app.post('/api/ai/generate-outputs', verifyActiveUser, async (req: AuthedRequest, res: Response) => {
    try {
      const valueTitle = String(req.body?.valueTitle || '').slice(0, 80);
      const division = String(req.body?.division || '').slice(0, 160);
      const activitiesRaw = Array.isArray(req.body?.activities) ? req.body.activities : [];
      const activities = activitiesRaw
        .slice(0, 15)
        .map((a: { id?: unknown; text?: unknown }) => ({
          id: String(a?.id || '').slice(0, 64),
          text: String(a?.text || '').trim().slice(0, 300),
        }))
        .filter((a: { id: string; text: string }) => a.id && a.text);

      if (activities.length === 0) {
        res.status(400).json({ error: 'Isi minimal satu kegiatan terlebih dahulu.' });
        return;
      }

      const listText = activities
        .map((a: { id: string; text: string }) => `${a.id}|${a.text}`)
        .join('\n');

      const raw = await runFastInteraction({
        system_instruction:
          'Asisten tabel SKP SMKN Dander. Untuk tiap baris (id|kegiatan), isi output (maks 8 kata) dan purpose/tujuan (maks 10 kata) secara formal dan ringkas. Kembalikan id persis sama.',
        input: `Nilai: ${valueTitle} (${division})\nData:\n${listText}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    output: { type: 'string' },
                    purpose: { type: 'string' },
                  },
                  required: ['id', 'output', 'purpose'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const parsed = JSON.parse(raw || '{"items":[]}') as {
        items?: { id: string; output: string; purpose: string }[];
      };
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      res.json({ items });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // 3. Adapt intro paragraph for non-Buku Induk Siswa divisions
  app.post('/api/ai/generate-intro', verifyActiveUser, async (req: AuthedRequest, res: Response) => {
    try {
      const valueTitle = String(req.body?.valueTitle || '').slice(0, 80);
      const division = String(req.body?.division || '').slice(0, 160);
      const position = String(req.body?.position || '').slice(0, 120);

      if (!valueTitle || !division) {
        res.status(400).json({ error: 'Nilai BerAKHLAK dan bagian tugas wajib diisi.' });
        return;
      }

      const paragraph = await runFastInteraction({
        system_instruction:
          'Tulis tepat 1 paragraf pengantar (2 kalimat formal bahasa Indonesia) untuk laporan SKP BerAKHLAK SMK Negeri Dander. Tanpa pembuka atau kutipan.',
        input: `Nilai: ${valueTitle}\nJabatan: ${position}\nBagian: ${division}\nContoh gaya: "Nilai Loyal bagi Tenaga Kependidikan pada bagian Buku Induk Siswa diwujudkan melalui integritas, dedikasi, kepatuhan pada peraturan, serta menjaga kerahasiaan data peserta didik dan nama baik instansi."`,
      });

      res.json({ paragraph });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIKAP DANDER server running on http://localhost:${PORT}`);
  });
}

void startServer();
