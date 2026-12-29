import { getFreshIdToken } from './firebase';

export class AiQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiQuotaError';
  }
}

const API_BASE = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
).replace(/\/$/, '');

async function postAi<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
  const token = await getFreshIdToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk ulang.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 24_000);

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        'Fitur AI belum terhubung ke server backend pada alamat ini. Anda tetap dapat mengisi kegiatan, output, tujuan, dan paragraf secara manual.'
      );
    }

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
    };

    if (!res.ok) {
      const msg =
        data.error ||
        'Layanan AI sedang tidak dapat diakses. Anda dapat mengisi data secara manual.';
      if (res.status === 429 || data.code === 'QUOTA_EXCEEDED') {
        throw new AiQuotaError(msg);
      }
      throw new Error(msg);
    }

    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Permintaan AI melewati batas waktu. Silakan coba lagi atau isi secara manual.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchSuggestedActivities(params: {
  valueTitle: string;
  division: string;
  position: string;
  previousActivities: string[];
}): Promise<string[]> {
  const res = await postAi<{ suggestions: string[] }>(
    '/api/ai/suggest-activities',
    params
  );
  return res.suggestions || [];
}

export async function fetchGeneratedOutputs(params: {
  valueTitle: string;
  division: string;
  activities: { id: string; text: string }[];
}): Promise<{ id: string; output: string; purpose: string }[]> {
  const res = await postAi<{
    items: { id: string; output: string; purpose: string }[];
  }>('/api/ai/generate-outputs', params);
  return res.items || [];
}

export async function fetchGeneratedIntro(params: {
  valueTitle: string;
  division: string;
  position: string;
}): Promise<string> {
  const res = await postAi<{ paragraph: string }>(
    '/api/ai/generate-intro',
    params
  );
  return res.paragraph || '';
}
