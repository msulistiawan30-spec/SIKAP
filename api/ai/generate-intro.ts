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

    if (!valueTitle || !division) {
      sendJson(res, 400, { error: 'Nilai BerAKHLAK dan bagian tugas wajib diisi.' });
      return;
    }

    const paragraph = await runFastInteraction({
      system_instruction:
        'Tulis tepat 1 paragraf pengantar (2 kalimat formal bahasa Indonesia) untuk laporan SKP BerAKHLAK SMK Negeri Dander. Tanpa pembuka atau kutipan.',
      input: `Nilai: ${valueTitle}\nJabatan: ${position}\nBagian: ${division}\nContoh gaya: "Nilai Loyal bagi Tenaga Kependidikan pada bagian Buku Induk Siswa diwujudkan melalui integritas, dedikasi, kepatuhan pada peraturan, serta menjaga kerahasiaan data peserta didik dan nama baik instansi."`,
    });

    sendJson(res, 200, { paragraph });
  } catch (err) {
    handleGeminiError(res, err);
  }
}
