import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Copy,
  Check,
  Calendar,
  ExternalLink,
  Globe,
  Lock,
} from 'lucide-react';
import {
  BERAKHLAK_VALUES,
  MONTH_DISPLAY_NAMES,
  formatPeriodKey,
  getLastDayOfMonth,
  getDriveMonthFolderName,
  getDriveMainFolderName,
  type BerakhlakMeta,
} from '../lib/constants';
import {
  getMonthlyReport,
  saveMonthlyReport,
  upsertReportStatus,
} from '../lib/firestoreService';
import { getCachedDriveAccessToken } from '../lib/firebase';
import { setFolderAnyoneCanView } from '../lib/driveService';
import type {
  InstitutionConfig,
  UserAccount,
  UserMonthlyReport,
  UserPrivateProfile,
  ValueReportData,
} from '../lib/types';
import { ReportCardEditor } from './ReportCardEditor';

interface ReportsWorkspaceProps {
  account: UserAccount;
  institution: InstitutionConfig;
  privateProfile: UserPrivateProfile | null;
  initialYear: number;
  initialMonth: number;
  autoOpenValueKey?: BerakhlakMeta['key'] | null;
  onClearAutoOpen?: () => void;
  searchFilter?: string;
  onPeriodChanged: (year: number, month: number) => void;
  onReportsMutated: () => void;
  onNeedReauth: () => Promise<string | null>;
  onRequestShareFolder: (report: UserMonthlyReport) => void;
}

export function ReportsWorkspace({
  account,
  institution,
  privateProfile,
  initialYear,
  initialMonth,
  autoOpenValueKey,
  onClearAutoOpen,
  searchFilter = '',
  onPeriodChanged,
  onReportsMutated,
  onNeedReauth,
  onRequestShareFolder,
}: ReportsWorkspaceProps) {
  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [report, setReport] = useState<UserMonthlyReport | null>(null);
  const [prevActivitiesMap, setPrevActivitiesMap] = useState<Record<string, string[]>>({});
  const [reportDate, setReportDate] = useState<string>(
    getLastDayOfMonth(initialYear, initialMonth)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [activeValue, setActiveValue] = useState<BerakhlakMeta | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [sharingNow, setSharingNow] = useState<boolean>(false);
  const onReportsMutatedRef = React.useRef(onReportsMutated);
  onReportsMutatedRef.current = onReportsMutated;

  useEffect(() => {
    setYear(initialYear);
    setMonth(initialMonth);
  }, [initialYear, initialMonth]);

  useEffect(() => {
    if (autoOpenValueKey) {
      const found = BERAKHLAK_VALUES.find((v) => v.key === autoOpenValueKey);
      if (found) setActiveValue(found);
      onClearAutoOpen?.();
    }
  }, [autoOpenValueKey, onClearAutoOpen]);

  const periodKey = formatPeriodKey(year, month);

  const loadPeriod = useCallback(async () => {
    setLoading(true);
    try {
      const prevYear = month === 1 ? year - 1 : year;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevKey = formatPeriodKey(prevYear, prevMonth);

      const [currDoc, prevDoc] = await Promise.all([
        getMonthlyReport(account.email, periodKey),
        getMonthlyReport(account.email, prevKey),
      ]);

      setReport(currDoc);
      setReportDate(currDoc?.reportDate || getLastDayOfMonth(year, month));

      const map: Record<string, string[]> = {};
      if (prevDoc?.values) {
        for (const v of BERAKHLAK_VALUES) {
          const acts = prevDoc.values[v.key]?.activities || [];
          map[v.key] = acts.map((a) => a.text).filter(Boolean);
        }
      }
      setPrevActivitiesMap(map);

      // Automatically upgrade existing unshared month folder to anyone-can-view when Drive token is ready
      const cachedToken = getCachedDriveAccessToken();
      if (currDoc?.driveMonthFolderId && !currDoc.isPublicShared && cachedToken) {
        void setFolderAnyoneCanView(cachedToken, currDoc.driveMonthFolderId)
          .then(async (sharedUrl) => {
            const upgraded: UserMonthlyReport = {
              ...currDoc,
              driveMonthFolderUrl: sharedUrl,
              isPublicShared: true,
            };
            await saveMonthlyReport(upgraded);
            setReport((prev) =>
              prev && prev.period === upgraded.period ? upgraded : prev
            );
            onReportsMutatedRef.current();
          })
          .catch(() => {
            // Will retry automatically when user copies link or uploads next PDF
          });
      }
    } finally {
      setLoading(false);
    }
  }, [account.email, periodKey, year, month]);

  useEffect(() => {
    void loadPeriod();
    onPeriodChanged(year, month);
  }, [loadPeriod, onPeriodChanged, year, month]);

  const completedValues = BERAKHLAK_VALUES.filter((v) =>
    Boolean(report?.values?.[v.key]?.driveFileId)
  ).map((v) => v.key);

  const completedCount = completedValues.length;
  const allComplete = completedCount >= 7;

  const ensureLocalReport = (): UserMonthlyReport => {
    return (
      report || {
        ownerEmail: account.email,
        period: periodKey,
        year,
        month,
        reportDate,
        values: {},
      }
    );
  };

  const handleSaveDraft = async (
    valueKey: BerakhlakMeta['key'],
    data: ValueReportData
  ) => {
    const base = ensureLocalReport();
    const updated: UserMonthlyReport = {
      ...base,
      reportDate,
      values: {
        ...base.values,
        [valueKey]: data,
      },
    };
    await saveMonthlyReport(updated);
    setReport(updated);
    onReportsMutated();
  };

  const handleUploadSuccess = async (params: {
    valueKey: BerakhlakMeta['key'];
    data: ValueReportData;
    mainFolderId: string;
    monthFolderId: string;
    monthFolderUrl: string;
    isPublicShared?: boolean;
  }) => {
    const base = ensureLocalReport();
    const nextValues = {
      ...base.values,
      [params.valueKey]: params.data,
    };
    const updated: UserMonthlyReport = {
      ...base,
      reportDate,
      driveMainFolderId: params.mainFolderId,
      driveMonthFolderId: params.monthFolderId,
      driveMonthFolderUrl: params.monthFolderUrl,
      isPublicShared:
        typeof params.isPublicShared === 'boolean'
          ? params.isPublicShared
          : base.isPublicShared,
      values: nextValues,
    };

    const nextCompleted = BERAKHLAK_VALUES.filter((v) =>
      Boolean(nextValues[v.key]?.driveFileId)
    ).map((v) => v.key);

    await Promise.all([
      saveMonthlyReport(updated),
      upsertReportStatus({
        ownerEmail: account.email,
        ownerName: account.name,
        period: periodKey,
        year,
        month,
        completedValues: nextCompleted,
      }),
    ]);

    setReport(updated);
    onReportsMutated();
  };

  const handleCopyFolderLink = async () => {
    if (!report?.driveMonthFolderUrl) return;
    let urlToCopy = report.driveMonthFolderUrl;

    if (report.driveMonthFolderId && !report.isPublicShared) {
      setSharingNow(true);
      try {
        let token = getCachedDriveAccessToken();
        if (!token) {
          token = await onNeedReauth();
        }
        if (token) {
          urlToCopy = await setFolderAnyoneCanView(token, report.driveMonthFolderId);
          const updated: UserMonthlyReport = {
            ...report,
            driveMonthFolderUrl: urlToCopy,
            isPublicShared: true,
          };
          await saveMonthlyReport(updated);
          setReport(updated);
          onReportsMutated();
        }
      } catch {
        // Fallback: still copy URL so user isn't blocked
      } finally {
        setSharingNow(false);
      }
    }

    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const filteredValues = BERAKHLAK_VALUES.filter((v) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      v.title.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q)
    );
  });

  const now = new Date();
  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-semibold text-blue-600 mb-1">
            Workspace Laporan SKP · BerAKHLAK
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {MONTH_DISPLAY_NAMES[month - 1]} {year}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Folder Drive: {getDriveMainFolderName(year, account.name)} /{' '}
            {getDriveMonthFolderName(month)}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Bulan
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {MONTH_DISPLAY_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {idx + 1}. {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Tahun
            </label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 mb-1">
              <Calendar className="w-3 h-3" />
              Tanggal Tanda Tangan
            </label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Folder Link & Progress Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-white border border-slate-200 rounded-2xl">
        <div className="flex items-center gap-3 min-w-0">
          {report?.isPublicShared ? (
            <Globe className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 tabular-nums">
              {completedCount} dari 7 Laporan Terunggah ({Math.round((completedCount / 7) * 100)}%)
            </p>
            <p className="text-xs text-slate-500 truncate">
              {report?.driveMonthFolderUrl
                ? report.isPublicShared
                  ? 'Akses otomatis aktif: siapa saja yang memiliki link dapat melihat (siap untuk Rumah ASN).'
                  : 'Klik "Salin Link untuk Rumah ASN" atau "Aktifkan Akses Link" untuk membuka akses siapa saja.'
                : 'Folder Google Drive dibuat & diatur otomatis menjadi siapa saja dengan link saat unggahan PDF pertama.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report?.driveMonthFolderUrl && !report.isPublicShared && (
            <button
              type="button"
              disabled={sharingNow}
              onClick={() => onRequestShareFolder(report)}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {sharingNow ? 'Mengaktifkan...' : 'Aktifkan Akses Link'}
            </button>
          )}
          {report?.driveMonthFolderUrl && (
            <>
              <button
                type="button"
                disabled={sharingNow}
                onClick={() => void handleCopyFolderLink()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Link Disalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    {sharingNow ? 'Menyiapkan Link...' : 'Salin Link untuk Rumah ASN'}
                  </>
                )}
              </button>
              <a
                href={report.driveMonthFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Buka Folder
              </a>
            </>
          )}
        </div>
      </div>

      {/* 7 Modern Color-Coded BerAKHLAK Cards */}
      {loading ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-44 bg-white border border-slate-200 rounded-2xl p-5 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredValues.map((v) => {
            const valData = report?.values?.[v.key];
            const isUploaded = Boolean(valData?.driveFileId);
            const actCount = valData?.activities?.length ?? 0;

            return (
              <div
                key={v.key}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-sm transition-shadow"
              >
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: v.accentColor }}
                />
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-mono font-semibold tabular-nums text-slate-500">
                        0{v.index}. BerAKHLAK
                      </span>
                      {isUploaded ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Terunggah
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {actCount > 0 ? `${actCount} draf kegiatan` : 'Belum diisi'}
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-slate-900">{v.title}</h2>
                    <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                      {v.description}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    {valData?.driveFileUrl ? (
                      <a
                        href={valData.driveFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Lihat PDF
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">A4 · Times New Roman</span>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveValue(v)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isUploaded
                          ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isUploaded ? 'Edit / Update' : 'Isi Laporan'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeValue && (
        <ReportCardEditor
          open={Boolean(activeValue)}
          onClose={() => setActiveValue(null)}
          account={account}
          institution={institution}
          signatureDataUrl={privateProfile?.signatureDataUrl}
          customIntroSaved={privateProfile?.introParagraphs?.[activeValue.key]}
          valueMeta={activeValue}
          year={year}
          month={month}
          reportDate={reportDate}
          initialData={report?.values?.[activeValue.key]}
          previousMonthActivities={prevActivitiesMap[activeValue.key] || []}
          existingMainFolderId={report?.driveMainFolderId}
          existingMonthFolderId={report?.driveMonthFolderId}
          existingMonthFolderUrl={report?.driveMonthFolderUrl}
          onSaveDraft={handleSaveDraft}
          onUploadSuccess={handleUploadSuccess}
          onNeedReauth={onNeedReauth}
        />
      )}
    </div>
  );
}
