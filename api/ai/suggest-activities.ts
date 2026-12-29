import {
  handleCors,
  handleGeminiError,
  readJsonBody,
  runFastInteraction,
  sendJson,
  verifyActiveUser,
  type ApiRequest,
  type ApiResponse,
} from '../_shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (handleCors(req, res)) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Metode tidak diizinkan.' });
    return;
  }

  const email = await verifyActiveUser(req, res);
  if (!email) return;

  try {
    const body = await readJsonBody(req);
    const valueTitle = String(body.valueTitle || '').slice(0, 80);
    const division = String(body.division || '').slice(0, 160);
    const position = String(body.position || '').slice(0, 120);
    const previousActivities = Array.isArray(body.previousActivities)
      ? body.previousActivities
          .slice(0, 15)
          .map((s: unknown) => String(s).slice(0, 180))
      : [];

    if (!valueTitle || !division) {
      sendJson(res, 400, { error: 'Nilai BerAKHLAK dan bagian tugas wajib diisi.' });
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

    sendJson(res, 200, { suggestions });
  } catch (err) {
    handleGeminiError(res, err);
  }
}
