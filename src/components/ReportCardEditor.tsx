import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  Wand2,
  ImagePlus,
  Eye,
  Upload,
  AlertTriangle,
  Check,
  X,
  Download,
  Save,
  ExternalLink,
  Loader2,
  FileText,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import {
  formatPeriodKey,
  isBukuIndukDivision,
  getDriveMainFolderName,
  getDriveMonthFolderName,
  type BerakhlakMeta,
} from '../lib/constants';
import {
  fetchGeneratedIntro,
  fetchGeneratedOutputs,
  fetchSuggestedActivities,
  AiQuotaError,
} from '../lib/aiClient';
import {
  compressEvidencePhoto,
  findMostSimilarActivity,
} from '../lib/imageUtils';
import { generateSkpPdf } from '../lib/pdfGenerator';
import {
  DriveAuthExpiredError,
  findOrCreateFolder,
  setFolderAnyoneCanView,
  uploadOrUpdatePdfInDrive,
} from '../lib/driveService';
import { getCachedDriveAccessToken } from '../lib/firebase';
import {
  listReportPhotos,
  saveMyCustomIntro,
  syncReportPhotos,
} from '../lib/firestoreService';
import type {
  ActivityItem,
  InstitutionConfig,
  PhotoEvidence,
  UserAccount,
  ValueReportData,
} from '../lib/types';
import { PdfDocumentPreview } from './PdfDocumentPreview';

interface ReportCardEditorProps {
  open: boolean;
  onClose: () => void;
  account: UserAccount;
  institution: InstitutionConfig;
  signatureDataUrl?: string;
  customIntroSaved?: string;
  valueMeta: BerakhlakMeta;
  year: number;
  month: number;
  reportDate: string;
  initialData?: ValueReportData;
  previousMonthActivities: string[];
  existingMainFolderId?: string;
  existingMonthFolderId?: string;
  existingMonthFolderUrl?: string;
  onSaveDraft: (valueKey: BerakhlakMeta['key'], data: ValueReportData) => Promise<void>;
  onUploadSuccess: (params: {
    valueKey: BerakhlakMeta['key'];
    data: ValueReportData;
    mainFolderId: string;
    monthFolderId: string;
    monthFolderUrl: string;
    isPublicShared?: boolean;
  }) => Promise<void>;
  onNeedReauth: () => Promise<string | null>;
}

type EditorTab = 'content' | 'photos' | 'preview';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function ReportCardEditor({
  open,
  onClose,
  account,
  institution,
  signatureDataUrl,
  customIntroSaved,
  valueMeta,
  year,
  month,
  reportDate,
  initialData,
  previousMonthActivities,
  existingMainFolderId,
  existingMonthFolderId,
  existingMonthFolderUrl,
  onSaveDraft,
  onUploadSuccess,
  onNeedReauth,
}: ReportCardEditorProps) {
  const isBukuInduk = isBukuIndukDivision(account.division);

  const defaultIntro = isBukuInduk
    ? valueMeta.defaultBukuIndukIntro
    : customIntroSaved ||
      `Nilai ${valueMeta.title} bagi ${account.position} pada bagian ${account.division} diwujudkan melalui pelaksanaan tugas secara profesional, bertanggung jawab, dan berorientasi pada kualitas layanan di SMK Negeri Dander.`;

  const [tab, setTab] = useState<EditorTab>('content');
  const [introParagraph, setIntroParagraph] = useState<string>(
    initialData?.introParagraph || defaultIntro
  );
  const [activities, setActivities] = useState<ActivityItem[]>(
    initialData?.activities && initialData.activities.length > 0
      ? initialData.activities
      : [{ id: makeId('act'), text: '', output: '', purpose: '', photoCount: 0 }]
  );
  const [photos, setPhotos] = useState<PhotoEvidence[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState<boolean>(false);
  const loadedPhotoIdsRef = useRef<string[]>([]);
  const periodKey = formatPeriodKey(year, month);

  // AI states with live response timer for transparency
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [checkedSuggestions, setCheckedSuggestions] = useState<Record<number, boolean>>({});
  const [loadingOutputs, setLoadingOutputs] = useState(false);
  const [loadingIntro, setLoadingIntro] = useState(false);
  const [savingIntro, setSavingIntro] = useState(false);
  const [aiElapsed, setAiElapsed] = useState<number>(0);
  const timerRef = useRef<number | null>(null);

  const [notice, setNotice] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string>('');
  const [needReauthButton, setNeedReauthButton] = useState(false);

  const anyAiBusy = loadingSuggest || loadingOutputs || loadingIntro;

  useEffect(() => {
    if (anyAiBusy) {
      const start = Date.now();
      setAiElapsed(0);
      timerRef.current = window.setInterval(() => {
        setAiElapsed((Date.now() - start) / 1000);
      }, 150);
    } else if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [anyAiBusy]);

  useEffect(() => {
    if (!open) return;
    setTab('content');
    setIntroParagraph(initialData?.introParagraph || defaultIntro);
    setActivities(
      initialData?.activities && initialData.activities.length > 0
        ? initialData.activities
        : [{ id: makeId('act'), text: '', output: '', purpose: '', photoCount: 0 }]
    );
    setPhotos([]);
    loadedPhotoIdsRef.current = [];
    setSuggestions([]);
    setCheckedSuggestions({});
    setNotice(null);
    setNeedReauthButton(false);

    let cancelled = false;
    setLoadingPhotos(true);
    listReportPhotos(account.email, periodKey, valueMeta.key)
      .then((saved) => {
        if (cancelled) return;
        setPhotos(saved);
        loadedPhotoIdsRef.current = saved.map((p) => p.id);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load saved photos:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingPhotos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, valueMeta.key, periodKey, account.email]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const validActivities = activities.filter((a) => a.text.trim().length > 0);

  const handleAddActivity = () => {
    setActivities((prev) => [
      ...prev,
      { id: makeId('act'), text: '', output: '', purpose: '', photoCount: 0 },
    ]);
  };

  const handleRemoveActivity = (id: string) => {
    setActivities((prev) => prev.filter((a) => a.id !== id));
    setPhotos((prev) => prev.filter((p) => p.activityId !== id));
  };

  const handleUpdateActivity = (
    id: string,
    field: 'text' | 'output' | 'purpose',
    val: string
  ) => {
    setActivities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, [field]: val } : a))
    );
  };

  const handleSuggestActivities = async () => {
    setLoadingSuggest(true);
    setNotice(null);
    setSuggestions([]);
    setCheckedSuggestions({});
    try {
      const result = await fetchSuggestedActivities({
        valueTitle: valueMeta.title,
        division: account.division,
        position: account.position,
        previousActivities: previousMonthActivities,
      });
      if (result.length === 0) {
        setNotice({
          type: 'warn',
          text: 'AI belum menghasilkan saran. Silakan tulis kegiatan secara manual.',
        });
      } else {
        setSuggestions(result);
      }
    } catch (err) {
      setNotice({
        type: err instanceof AiQuotaError ? 'warn' : 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal meminta saran kegiatan. Silakan isi manual.',
      });
    } finally {
      setLoadingSuggest(false);
    }
  };

  const handleApplyCheckedSuggestions = () => {
    const selected = suggestions.filter((_, idx) => checkedSuggestions[idx]);
    if (selected.length === 0) {
      setNotice({
        type: 'warn',
        text: 'Centang minimal satu kegiatan yang benar-benar telah Anda lakukan.',
      });
      return;
    }

    setActivities((prev) => {
      const nonEmpty = prev.filter((a) => a.text.trim().length > 0);
      const added: ActivityItem[] = selected.map((text) => ({
        id: makeId('act'),
        text,
        output: '',
        purpose: '',
        photoCount: 0,
      }));
      return [...nonEmpty, ...added];
    });
    setSuggestions([]);
    setCheckedSuggestions({});
    setNotice({
      type: 'ok',
      text: `${selected.length} kegiatan ditambahkan. Klik "Isi dengan AI" untuk membuat Output & Tujuan.`,
    });
  };

  const handleFillOutputsWithAi = async () => {
    if (validActivities.length === 0) {
      setNotice({
        type: 'warn',
        text: 'Tuliskan minimal satu kegiatan terlebih dahulu sebelum mengisi Output & Tujuan dengan AI.',
      });
      return;
    }
    setLoadingOutputs(true);
    setNotice(null);
    try {
      const items = await fetchGeneratedOutputs({
        valueTitle: valueMeta.title,
        division: account.division,
        activities: validActivities.map((a) => ({ id: a.id, text: a.text.trim() })),
      });
      const map = new Map(items.map((it) => [it.id, it]));
      setActivities((prev) =>
        prev.map((a) => {
          const found = map.get(a.id);
          if (!found) return a;
          return {
            ...a,
            output: found.output || a.output,
            purpose: found.purpose || a.purpose,
          };
        })
      );
      setNotice({
        type: 'ok',
        text: 'Output (maks. 8 kata) dan Tujuan (maks. 10 kata) berhasil diisi otomatis.',
      });
    } catch (err) {
      setNotice({
        type: err instanceof AiQuotaError ? 'warn' : 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Kuota AI habis atau gagal terhubung. Anda dapat mengisi secara manual.',
      });
    } finally {
      setLoadingOutputs(false);
    }
  };

  const handleGenerateIntro = async () => {
    setLoadingIntro(true);
    setNotice(null);
    try {
      const paragraph = await fetchGeneratedIntro({
        valueTitle: valueMeta.title,
        division: account.division,
        position: account.position,
      });
      if (paragraph) {
        setIntroParagraph(paragraph);
        setNotice({
          type: 'ok',
          text: 'Paragraf pengantar telah disesuaikan oleh AI. Periksa lalu klik "Simpan".',
        });
      }
    } catch (err) {
      setNotice({
        type: err instanceof AiQuotaError ? 'warn' : 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyesuaikan paragraf. Silakan tulis secara manual.',
      });
    } finally {
      setLoadingIntro(false);
    }
  };

  const handleSaveIntroPreference = async () => {
    setSavingIntro(true);
    setNotice(null);
    try {
      await saveMyCustomIntro(account.email, valueMeta.key, introParagraph);
      setNotice({
        type: 'ok',
        text: 'Paragraf pengantar disimpan untuk digunakan bulan berikutnya.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan paragraf.',
      });
    } finally {
      setSavingIntro(false);
    }
  };

  const handlePhotoUpload = async (
    activityId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setNotice(null);
    try {
      const added: PhotoEvidence[] = [];
      for (const file of files) {
        const compressed = await compressEvidencePhoto(file);
        added.push({
          id: makeId('ph'),
          activityId,
          fileName: file.name,
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses foto bukti.',
      });
    }
    e.target.value = '';
  };

  const handleReplacePhoto = async (
    oldPhoto: PhotoEvidence,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const compressed = await compressEvidencePhoto(file);
      const replacement: PhotoEvidence = {
        id: makeId('ph'),
        activityId: oldPhoto.activityId,
        fileName: file.name,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
      };
      setPhotos((prev) =>
        prev.map((p) => (p.id === oldPhoto.id ? replacement : p))
      );
      setNotice({
        type: 'ok',
        text: 'Foto diganti. Klik "Simpan Draf" atau "Perbarui & Upload" untuk menyimpan perubahan.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengganti foto bukti.',
      });
    }
    e.target.value = '';
  };

  const buildCurrentValueData = (): ValueReportData => {
    const cleaned = activities
      .filter((a) => a.text.trim().length > 0)
      .map((a) => ({
        ...a,
        text: a.text.trim(),
        output: a.output.trim(),
        purpose: a.purpose.trim(),
        photoCount: photos.filter((p) => p.activityId === a.id).length,
      }));
    return {
      introParagraph: introParagraph.trim(),
      activities: cleaned,
      driveFileId: initialData?.driveFileId,
      driveFileName: initialData?.driveFileName,
      driveFileUrl: initialData?.driveFileUrl,
      generatedAt: initialData?.generatedAt,
    };
  };

  const handleSaveDraftClick = async () => {
    setSavingDraft(true);
    setNotice(null);
    try {
      const currentPhotos = photos;
      await onSaveDraft(valueMeta.key, buildCurrentValueData());
      const syncedIds = await syncReportPhotos({
        email: account.email,
        period: periodKey,
        valueKey: valueMeta.key,
        previousIds: loadedPhotoIdsRef.current,
        currentPhotos,
      });
      loadedPhotoIdsRef.current = syncedIds;
      setNotice({
        type: 'ok',
        text: 'Draf kegiatan dan foto bukti berhasil tersimpan.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan draf.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const validateForPdf = (): string | null => {
    if (introParagraph.trim().length < 20) {
      return 'Paragraf pengantar terlalu pendek.';
    }
    if (validActivities.length === 0) {
      setTab('content');
      return 'Tambahkan minimal satu kegiatan terlebih dahulu.';
    }
    if (photos.length === 0) {
      setTab('photos');
      return 'Unggah minimal satu foto bukti dokumentasi yang dipasangkan dengan kegiatan.';
    }
    return null;
  };

  const handlePreviewPdf = async () => {
    const validationErr = validateForPdf();
    if (validationErr) {
      setNotice({ type: 'warn', text: validationErr });
      return;
    }
    setGeneratingPreview(true);
    setNotice(null);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const res = await generateSkpPdf({
        institution,
        user: account,
        signatureDataUrl,
        valueMeta,
        introParagraph: introParagraph.trim(),
        activities: validActivities,
        photos,
        reportDate,
      });
      setPreviewUrl(res.objectUrl);
      setPreviewFileName(res.fileName);
      setTab('preview');
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat pratinjau PDF.',
      });
    } finally {
      setGeneratingPreview(false);
    }
  };

  const handleGenerateAndUpload = async (overrideToken?: string) => {
    const validationErr = validateForPdf();
    if (validationErr) {
      setNotice({ type: 'warn', text: validationErr });
      return;
    }

    const token = overrideToken ?? getCachedDriveAccessToken();
    if (!token) {
      setNeedReauthButton(true);
      setNotice({
        type: 'warn',
        text: 'Izin Google Drive belum aktif atau kedaluwarsa. Klik "Masuk Ulang Google Drive" untuk melanjutkan.',
      });
      return;
    }

    setUploading(true);
    setNeedReauthButton(false);
    setNotice(null);

    try {
      const pdf = await generateSkpPdf({
        institution,
        user: account,
        signatureDataUrl,
        valueMeta,
        introParagraph: introParagraph.trim(),
        activities: validActivities,
        photos,
        reportDate,
      });

      let mainFolderId = existingMainFolderId;
      if (!mainFolderId) {
        const mainFolder = await findOrCreateFolder(
          token,
          getDriveMainFolderName(year, account.name)
        );
        mainFolderId = mainFolder.id;
      }

      let monthFolderId = existingMonthFolderId;
      let monthFolderUrl = existingMonthFolderUrl || '';
      if (!monthFolderId) {
        const monthFolder = await findOrCreateFolder(
          token,
          getDriveMonthFolderName(month),
          mainFolderId
        );
        monthFolderId = monthFolder.id;
        monthFolderUrl = monthFolder.webViewLink;
      } else if (!monthFolderUrl) {
        monthFolderUrl = `https://drive.google.com/drive/folders/${monthFolderId}`;
      }

      const uploaded = await uploadOrUpdatePdfInDrive(token, {
        folderId: monthFolderId,
        fileName: pdf.fileName,
        pdfBlob: pdf.blob,
        existingFileId: initialData?.driveFileId,
      });

      let isPublicShared = false;
      try {
        monthFolderUrl = await setFolderAnyoneCanView(token, monthFolderId);
        isPublicShared = true;
      } catch (shareErr) {
        if (shareErr instanceof DriveAuthExpiredError) {
          throw shareErr;
        }
        console.warn('Auto share folder failed:', shareErr);
      }

      const savedData: ValueReportData = {
        ...buildCurrentValueData(),
        driveFileId: uploaded.fileId,
        driveFileName: uploaded.fileName,
        driveFileUrl: uploaded.webViewLink,
        generatedAt: new Date().toISOString(),
      };

      await onUploadSuccess({
        valueKey: valueMeta.key,
        data: savedData,
        mainFolderId,
        monthFolderId,
        monthFolderUrl,
        isPublicShared,
      });

      const syncedIds = await syncReportPhotos({
        email: account.email,
        period: periodKey,
        valueKey: valueMeta.key,
        previousIds: loadedPhotoIdsRef.current,
        currentPhotos: photos,
      });
      loadedPhotoIdsRef.current = syncedIds;

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(pdf.objectUrl);
      setPreviewFileName(pdf.fileName);
      setTab('preview');

      setNotice({
        type: 'ok',
        text: initialData?.driveFileId
          ? `File "${uploaded.fileName}" diperbarui di Google Drive tanpa duplikat.`
          : `File "${uploaded.fileName}" berhasil diunggah ke Google Drive Anda.`,
      });
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedReauthButton(true);
        setNotice({ type: 'warn', text: err.message });
      } else {
        setNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal mengunggah PDF ke Google Drive.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleReauthAndRetry = async () => {
    const freshToken = await onNeedReauth();
    if (freshToken) {
      await handleGenerateAndUpload(freshToken);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[94vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header with Value Accent */}
        <div
          className="px-5 py-4 text-white shrink-0 flex items-start justify-between gap-4"
          style={{
            background: `linear-gradient(135deg, #0f172a 0%, ${valueMeta.accentColor} 140%)`,
          }}
        >
          <div>
            <p className="text-[11px] font-medium text-white/80">
              Laporan {valueMeta.index} dari 7 · {account.division}
            </p>
            <h2 className="text-lg font-bold tracking-tight mt-0.5">
              {valueMeta.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg cursor-pointer"
            aria-label="Tutup editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Step Tabs */}
        <div className="flex items-center gap-1 px-4 py-2.5 bg-slate-50 border-b border-slate-200 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('content')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'content'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            1. Pengantar & Kegiatan ({validActivities.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('photos')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'photos'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
            2. Bukti Foto ({loadingPhotos ? '...' : photos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'preview'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            3. Pratinjau PDF
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Live AI Status Indicator */}
          {anyAiBusy && (
            <div className="flex items-center gap-3 px-4 py-3 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-900">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
              <span className="font-medium">
                AI sedang memproses permintaan...{' '}
                <span className="font-mono tabular-nums text-xs text-blue-700">
                  ({aiElapsed.toFixed(1)}d)
                </span>
              </span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : notice.type === 'warn'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{notice.text}</span>
              {needReauthButton && (
                <button
                  type="button"
                  onClick={() => void handleReauthAndRetry()}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                >
                  Masuk Ulang Google Drive
                </button>
              )}
            </div>
          )}

          {initialData?.driveFileUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
              <span>
                Sudah terunggah: <strong>{initialData.driveFileName}</strong>. Generate ulang memperbarui file lama.
              </span>
              <a
                href={initialData.driveFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                Lihat di Drive
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* TAB 1: Paragraf Pengantar & Kegiatan */}
          {tab === 'content' && (
            <div className="space-y-6">
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-bold text-slate-900">
                    Paragraf Pengantar ({valueMeta.title})
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isBukuInduk && (
                      <button
                        type="button"
                        onClick={() => void handleGenerateIntro()}
                        disabled={anyAiBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Sesuaikan AI
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveIntroPreference()}
                      disabled={savingIntro}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingIntro ? 'Menyimpan...' : 'Simpan Paragraf'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={introParagraph}
                  onChange={(e) => setIntroParagraph(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl leading-relaxed"
                />
                <p className="text-xs text-slate-500">
                  {isBukuInduk
                    ? 'Disalin sesuai format resmi Buku Induk Siswa SMK Negeri Dander.'
                    : 'Gunakan AI untuk menyesuaikan paragraf dengan jabatan dan bagian Anda.'}
                </p>
              </section>

              <section className="space-y-3 pt-4 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Tabel Kegiatan, Output & Tujuan
                    </h3>
                    <p className="text-xs text-slate-500">
                      Satu klik &quot;Isi dengan AI&quot; langsung mengisi Output (maks. 8 kata) &amp; Tujuan (maks. 10 kata).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSuggestActivities()}
                      disabled={anyAiBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      Sarankan Kegiatan
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFillOutputsWithAi()}
                      disabled={anyAiBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Isi dengan AI
                    </button>
                  </div>
                </div>

                {suggestions.length > 0 && (
                  <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                    <p className="text-xs font-semibold text-blue-900">
                      Saran kegiatan baru (berbeda dari bulan lalu). Centang hanya kegiatan yang benar-benar telah Anda lakukan:
                    </p>
                    <div className="space-y-2">
                      {suggestions.map((s, idx) => (
                        <label
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checkedSuggestions[idx])}
                            onChange={(e) =>
                              setCheckedSuggestions((prev) => ({
                                ...prev,
                                [idx]: e.target.checked,
                              }))
                            }
                            className="mt-1 rounded border-slate-300 text-blue-600"
                          />
                          <span>{s}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleApplyCheckedSuggestions}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Tambahkan yang Dicentang
                      </button>
                      <button
                        type="button"
                        onClick={() => setSuggestions([])}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3.5">
                  {activities.map((act, idx) => {
                    const similar = findMostSimilarActivity(
                      act.text,
                      previousMonthActivities
                    );
                    return (
                      <div
                        key={act.id}
                        className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 font-mono tabular-nums">
                            Kegiatan #{idx + 1}
                          </span>
                          {activities.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveActivity(act.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          )}
                        </div>

                        <textarea
                          rows={2}
                          value={act.text}
                          onChange={(e) =>
                            handleUpdateActivity(act.id, 'text', e.target.value)
                          }
                          placeholder="Tuliskan kegiatan nyata yang telah dilaksanakan..."
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        />

                        {similar && (
                          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                              Mirip ({Math.round(similar.score * 100)}%) dengan bulan lalu: &ldquo;{similar.text}&rdquo;.
                            </span>
                          </div>
                        )}

                        <div className="grid sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Output yang dihasilkan (maks. 8 kata)
                            </label>
                            <input
                              type="text"
                              value={act.output}
                              onChange={(e) =>
                                handleUpdateActivity(act.id, 'output', e.target.value)
                              }
                              placeholder="Otomatis dengan AI atau isi manual"
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Tujuan (maks. 10 kata)
                            </label>
                            <input
                              type="text"
                              value={act.purpose}
                              onChange={(e) =>
                                handleUpdateActivity(act.id, 'purpose', e.target.value)
                              }
                              placeholder="Otomatis dengan AI atau isi manual"
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleAddActivity}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Kegiatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('photos')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 cursor-pointer"
                  >
                    Lanjut ke Bukti Foto →
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: Foto Bukti Dokumentasi */}
          {tab === 'photos' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Pengingat Privasi Siswa:</strong> Sebelum mengunggah foto bukti, buramkan data pribadi siswa (NIK, NISN lengkap, alamat rumah, atau nomor telepon). Minimal 1 foto per laporan.
                </span>
              </div>

              {validActivities.length === 0 ? (
                <div className="text-center py-10 px-4 border border-dashed border-slate-300 rounded-xl text-sm text-slate-500">
                  Isi minimal satu kegiatan pada tab <strong>1. Pengantar &amp; Kegiatan</strong> terlebih dahulu.
                </div>
              ) : (
                <div className="space-y-4">
                  {validActivities.map((act, idx) => {
                    const actPhotos = photos.filter((p) => p.activityId === act.id);
                    return (
                      <div
                        key={act.id}
                        className="border border-slate-200 rounded-xl p-4 bg-white space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-semibold text-slate-500">
                              Kegiatan #{idx + 1} · {actPhotos.length} foto
                            </p>
                            <p className="text-sm font-medium text-slate-900 mt-0.5">
                              {act.text}
                            </p>
                          </div>
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer whitespace-nowrap self-start sm:self-auto">
                            <ImagePlus className="w-4 h-4" />
                            Unggah Foto Bukti
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={(e) => void handlePhotoUpload(act.id, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>

                        {loadingPhotos ? (
                          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                            <span>Memuat foto tersimpan...</span>
                          </div>
                        ) : actPhotos.length > 0 ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                            {actPhotos.map((ph) => (
                              <div
                                key={ph.id}
                                className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col"
                              >
                                <div className="relative">
                                  <img
                                    src={ph.dataUrl}
                                    alt={ph.fileName}
                                    className="w-full h-32 object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPhotos((prev) => prev.filter((p) => p.id !== ph.id))
                                    }
                                    className="absolute top-1.5 right-1.5 p-1 bg-slate-900/80 text-white rounded-md hover:bg-red-600 cursor-pointer"
                                    aria-label="Hapus foto"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="px-2 py-1.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
                                  <span
                                    className="text-[11px] text-slate-600 truncate"
                                    title={ph.fileName}
                                  >
                                    {ph.fileName}
                                  </span>
                                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap shrink-0">
                                    <RefreshCw className="w-3 h-3" />
                                    Ganti
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => void handleReplacePhoto(ph, e)}
                                      className="sr-only"
                                    />
                                  </label>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">
                            Belum ada foto dipasangkan dengan kegiatan ini.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Pratinjau PDF (Native A4 rendering, never blocked by nested iframe) */}
          {tab === 'preview' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {previewFileName ||
                    `${valueMeta.index}. Laporan Kegiatan ${valueMeta.title} ${account.name}.pdf`}
                </p>
                {previewUrl ? (
                  <a
                    href={previewUrl}
                    download={previewFileName}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh PDF
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handlePreviewPdf()}
                    disabled={generatingPreview}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {generatingPreview ? 'Menyiapkan PDF...' : 'Siapkan File Unduhan'}
                  </button>
                )}
              </div>

              <PdfDocumentPreview
                institution={institution}
                user={account}
                signatureDataUrl={signatureDataUrl}
                valueMeta={valueMeta}
                introParagraph={introParagraph}
                activities={validActivities}
                photos={photos}
                reportDate={reportDate}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => void handleSaveDraftClick()}
            disabled={savingDraft || uploading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {savingDraft ? 'Menyimpan...' : 'Simpan Draf'}
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handlePreviewPdf()}
              disabled={generatingPreview || uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              {generatingPreview ? 'Menyusun...' : 'Pratinjau PDF'}
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateAndUpload()}
              disabled={uploading || generatingPreview}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {uploading
                ? 'Mengunggah...'
                : initialData?.driveFileId
                ? 'Perbarui & Upload'
                : 'Generate & Upload'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
