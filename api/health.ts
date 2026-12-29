import { handleCors, sendJson, type ApiRequest, type ApiResponse } from './_shared.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  if (handleCors(req, res)) return;
  sendJson(res, 200, { ok: true });
}
