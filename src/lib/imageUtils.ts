export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}

export async function compressSignaturePng(
  file: File,
  maxWidth = 420
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/png')) {
    throw new Error('Tanda tangan harus berformat PNG (latar transparan disarankan).');
  }
  const src = await readFileAsDataUrl(file);
  const img = await loadImage(src);

  const scale = Math.min(1, maxWidth / img.width);
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar.');

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/png');
  if (dataUrl.length > 300000) {
    const smallerScale = Math.min(1, 280 / img.width);
    const w2 = Math.max(1, Math.round(img.width * smallerScale));
    const h2 = Math.max(1, Math.round(img.height * smallerScale));
    canvas.width = w2;
    canvas.height = h2;
    ctx.clearRect(0, 0, w2, h2);
    ctx.drawImage(img, 0, 0, w2, h2);
    dataUrl = canvas.toDataURL('image/png');
    return { dataUrl, width: w2, height: h2 };
  }

  return { dataUrl, width, height };
}

export async function compressLogoImage(
  file: File,
  maxSize = 320
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File logo harus berupa gambar (PNG atau JPG).');
  }
  const src = await readFileAsDataUrl(file);
  const img = await loadImage(src);

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar.');

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl =
    file.type === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', 0.85);

  if (dataUrl.length > 320000) {
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      width,
      height,
    };
  }
  return { dataUrl, width, height };
}

export async function compressEvidencePhoto(
  file: File,
  maxWidth = 1100,
  quality = 0.78
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Bukti dokumentasi harus berupa file gambar (JPG/PNG/WEBP).');
  }
  const src = await readFileAsDataUrl(file);
  const img = await loadImage(src);

  const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung kompresi foto.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  if (dataUrl.length > 650000) {
    const smallerScale = Math.min(1, 820 / Math.max(img.width, img.height));
    const w2 = Math.max(1, Math.round(img.width * smallerScale));
    const h2 = Math.max(1, Math.round(img.height * smallerScale));
    canvas.width = w2;
    canvas.height = h2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w2, h2);
    ctx.drawImage(img, 0, 0, w2, h2);
    dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    return { dataUrl, width: w2, height: h2 };
  }
  return { dataUrl, width, height };
}

export async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Indonesian-aware Jaccard similarity check for comparing activities against previous month
const STOPWORDS = new Set([
  'dan', 'yang', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'dalam',
  'oleh', 'atau', 'serta', 'bagi', 'sebagai', 'secara', 'telah', 'akan',
  'ini', 'itu', 'siswa', 'peserta', 'didik', 'data', 'sekolah',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(words);
}

export function findMostSimilarActivity(
  candidate: string,
  previousTexts: string[]
): { text: string; score: number } | null {
  const candTokens = tokenize(candidate);
  if (candTokens.size < 2 || previousTexts.length === 0) return null;

  let best: { text: string; score: number } | null = null;
  for (const prev of previousTexts) {
    const prevTokens = tokenize(prev);
    if (prevTokens.size === 0) continue;
    let intersection = 0;
    for (const token of candTokens) {
      if (prevTokens.has(token)) intersection += 1;
    }
    const union = new Set([...candTokens, ...prevTokens]).size;
    const score = union > 0 ? intersection / union : 0;
    if (!best || score > best.score) {
      best = { text: prev, score };
    }
  }

  return best && best.score >= 0.55 ? best : null;
}
