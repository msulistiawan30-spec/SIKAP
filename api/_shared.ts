import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface ApiRequest extends IncomingMessage {
  method?: string;
  headers: IncomingMessage['headers'];
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
}

const BOOTSTRAP_ADMIN_EMAIL = 'msulistiawan30@admin.smk.belajar.id';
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

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  const envProject = process.env.FIREBASE_PROJECT_ID;
  const envDb = process.env.FIREBASE_DATABASE_ID;
  if (envProject && envDb) {
    return { projectId: envProject, databaseId: envDb };
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: envProject || parsed.projectId || 'gen-lang-client-0766510169',
      databaseId:
        envDb ||
        parsed.firestoreDatabaseId ||
        'ai-studio-63f7bb49-9ea6-4c17-821b-8b24e87727c0',
    };
  } catch {
    return {
      projectId: envProject || 'gen-lang-client-0766510169',
      databaseId: envDb || 'ai-studio-63f7bb49-9ea6-4c17-821b-8b24e87727c0',
    };
  }
}

const { projectId: PROJECT_ID, databaseId: DATABASE_ID } = loadFirebaseConfig();

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const activeUserCache = new Map<string, number>();
const CACHE_TTL_MS = 60_000;

export function sendJson(res: ApiResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function handleCors(req: ApiRequest, res: ApiResponse): boolean {
  const originHeader = req.headers.origin;
  const origin = typeof originHeader === 'string' ? originHeader.replace(/\/$/, '') : '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function verifyActiveUser(
  req: ApiRequest,
  res: ApiResponse
): Promise<string | null> {
  try {
    const authHeaderRaw = req.headers.authorization;
    const authHeader = typeof authHeaderRaw === 'string' ? authHeaderRaw : '';
    if (!authHeader.startsWith('Bearer ')) {
      sendJson(res, 401, { error: 'Token autentikasi tidak ditemukan.' });
      return null;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      sendJson(res, 401, { error: 'Token autentikasi kosong.' });
      return null;
    }

    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
    const emailVerified = payload.email_verified === true;

    if (!email || !emailVerified) {
      sendJson(res, 403, { error: 'Email akun Google belum terverifikasi.' });
      return null;
    }

    if (email === BOOTSTRAP_ADMIN_EMAIL) {
      return email;
    }

    const cachedUntil = activeUserCache.get(email);
    if (cachedUntil && cachedUntil > Date.now()) {
      return email;
    }

    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      PROJECT_ID
    )}/databases/${encodeURIComponent(DATABASE_ID)}/documents/users/${encodeURIComponent(
      email
    )}`;

    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (!fsRes.ok) {
      sendJson(res, 403, { error: 'Akun belum terdaftar, hubungi administrator.' });
      return null;
    }

    const docJson = (await fsRes.json()) as {
      fields?: { status?: { stringValue?: string } };
    };
    const status = docJson.fields?.status?.stringValue;
    if (status !== 'active') {
      activeUserCache.delete(email);
      sendJson(res, 403, { error: 'Akun Anda tidak aktif, hubungi administrator.' });
      return null;
    }

    activeUserCache.set(email, Date.now() + CACHE_TTL_MS);
    return email;
  } catch (err) {
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    sendJson(res, 401, { error: 'Sesi login tidak valid. Silakan masuk ulang.' });
    return null;
  }
}

export async function runFastInteraction(
  params: Omit<Parameters<typeof ai.interactions.create>[0], 'model' | 'store' | 'generation_config'>
): Promise<string> {
  const attempt = async (model: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const supportsMinimal =
        model === 'gemini-3.5-flash-lite' || model === 'gemini-helium';
      const interaction = await Promise.race([
        ai.interactions.create({
          ...params,
          model,
          stream: false,
          store: false,
          ...(supportsMinimal
            ? { generation_config: { thinking_level: 'minimal' } }
            : {}),
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => reject(new Error('AI_TIMEOUT')));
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
    if (
      msg.includes('429') ||
      msg.toLowerCase().includes('quota') ||
      msg.includes('RESOURCE_EXHAUSTED')
    ) {
      throw err;
    }
    console.warn(
      `Primary model ${PRIMARY_FAST_MODEL} failed (${msg}), falling back to ${FALLBACK_MODEL}`
    );
    return await attempt(FALLBACK_MODEL);
  }
}

export function handleGeminiError(res: ApiResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  console.error('Gemini API error:', message);
  if (
    message.includes('429') ||
    message.toLowerCase().includes('quota') ||
    message.includes('RESOURCE_EXHAUSTED')
  ) {
    sendJson(res, 429, {
      code: 'QUOTA_EXCEEDED',
      error:
        'Kuota AI sementara habis. Anda tetap dapat mengisi kegiatan, output, tujuan, dan paragraf secara manual.',
    });
    return;
  }
  if (message.includes('AI_TIMEOUT')) {
    sendJson(res, 504, {
      code: 'AI_TIMEOUT',
      error: 'Respons AI terlalu lama. Silakan coba lagi atau isi secara manual.',
    });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    sendJson(res, 503, {
      code: 'API_KEY_MISSING',
      error: 'Layanan AI belum dikonfigurasi. Silakan isi data secara manual.',
    });
    return;
  }
  sendJson(res, 500, {
    code: 'AI_ERROR',
    error: 'Gagal memproses permintaan AI. Silakan coba lagi atau isi secara manual.',
  });
}
