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
    const activitiesRaw = Array.isArray(body.activities) ? body.activities : [];
    const activities = activitiesRaw
      .slice(0, 15)
      .map((a: { id?: unknown; text?: unknown }) => ({
        id: String(a?.id || '').slice(0, 64),
        text: String(a?.text || '').trim().slice(0, 300),
      }))
      .filter((a: { id: string; text: string }) => a.id && a.text);

    if (activities.length === 0) {
      sendJson(res, 400, { error: 'Isi minimal satu kegiatan terlebih dahulu.' });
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
    sendJson(res, 200, { items });
  } catch (err) {
    handleGeminiError(res, err);
  }
}
