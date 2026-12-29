import React, { useState } from 'react';
import {
  FileText,
  ExternalLink,
  Copy,
  Check,
  FolderOpen,
  ArrowRight,
  Lock,
  Globe,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PenTool,
  Award,
  Archive,
  ClipboardCheck,
  ChevronRight,
  BarChart3,
  PieChart,
} from 'lucide-react';
import {
  BERAKHLAK_VALUES,
  MONTH_DISPLAY_NAMES,
  MONTH_SHORT_NAMES,
  formatPeriodKey,
  type BerakhlakMeta,
} from '../lib/constants';
import type { UserAccount, UserMonthlyReport } from '../lib/types';

interface UserDashboardProps {
  account: UserAccount;
  reports: UserMonthlyReport[];
  activeYear: number;
  activeMonth: number;
  hasSignature: boolean;
  onOpenPeriod: (year: number, month: number) => void;
  onQuickOpenValue: (year: number, month: number, meta: BerakhlakMeta) => void;
  onGoToProfile: () => void;
  onRequestShareFolder: (report: UserMonthlyReport) => void;
}

export function UserDashboard({
  account,
  reports,
  activeYear,
  activeMonth,
  hasSignature,
  onOpenPeriod,
  onQuickOpenValue,
  onGoToProfile,
  onRequestShareFolder,
}: UserDashboardProps) {
  const activePeriod = formatPeriodKey(activeYear, activeMonth);
  const [copiedPeriod, setCopiedPeriod] = useState<string | null>(null);

  const currentReport = reports.find((r) => r.period === activePeriod);

  const uploadedCount = currentReport
    ? BERAKHLAK_VALUES.filter((v) => Boolean(currentReport.values?.[v.key]?.driveFileId)).length
    : 0;
  const draftCount = currentReport
    ? BERAKHLAK_VALUES.filter((v) => {
        const val = currentReport.values?.[v.key];
        return !val?.driveFileId && (val?.activities?.length ?? 0) > 0;
      }).length
    : 0;
  const emptyCount = Math.max(0, 7 - uploadedCount - draftCount);
  const totalActivitiesCount = currentReport
    ? BERAKHLAK_VALUES.reduce(
        (acc, v) => acc + (currentReport.values?.[v.key]?.activities?.length ?? 0),
        0
      )
    : 0;

  const remainingCount = 7 - uploadedCount;
  const progressPct = Math.round((uploadedCount / 7) * 100);

  // Build 12-month chart data for activeYear
  const monthlyStats = MONTH_SHORT_NAMES.map((short, idx) => {
    const m = idx + 1;
    const key = formatPeriodKey(activeYear, m);
    const rep = reports.find((r) => r.period === key);
    const done = rep
      ? BERAKHLAK_VALUES.filter((v) => Boolean(rep.values?.[v.key]?.driveFileId)).length
      : 0;
    return { month: m, short, done, isActive: m === activeMonth };
  });

  // Donut SVG math
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - uploadedCount / 7);

  const handleCopyLink = async (period: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPeriod(period);
      setTimeout(() => setCopiedPeriod(null), 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Periode aktif: <span className="font-semibold text-slate-800">{MONTH_DISPLAY_NAMES[activeMonth - 1]} {activeYear}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span>{account.division}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {currentReport?.driveMonthFolderUrl && (
            <button
              type="button"
              onClick={() =>
                void handleCopyLink(currentReport.period, currentReport.driveMonthFolderUrl!)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedPeriod === currentReport.period ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Link Disalin
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-blue-600" />
                  Salin Link Rumah ASN
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenPeriod(activeYear, activeMonth)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Kelola 7 Laporan
          </button>
        </div>
      </div>

      {/* 4 Vibrant Executive KPI Cards (inspired directly by Buku Induk Siswa screenshot) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Blue */}
        <button
          type="button"
          onClick={() => onOpenPeriod(activeYear, activeMonth)}
          className="group relative overflow-hidden text-left rounded-2xl p-5 text-white bg-gradient-to-br from-blue-600 to-cyan-600 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <p className="text-3xl font-bold tabular-nums tracking-tight">
            {uploadedCount}/7
          </p>
          <p className="text-xs font-medium text-blue-50 mt-1">
            Laporan Terunggah ({MONTH_SHORT_NAMES[activeMonth - 1]})
          </p>
          <div className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-white/95 group-hover:translate-x-0.5 transition-transform">
            Lihat Detail <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <FileText className="w-16 h-16 text-white/15 absolute -right-2 -bottom-2 pointer-events-none" />
        </button>

        {/* Card 2: Emerald */}
        <button
          type="button"
          onClick={() => onOpenPeriod(activeYear, activeMonth)}
          className="group relative overflow-hidden text-left rounded-2xl p-5 text-white bg-gradient-to-br from-emerald-500 to-teal-600 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <p className="text-3xl font-bold tabular-nums tracking-tight">
            {progressPct}%
          </p>
          <p className="text-xs font-medium text-emerald-50 mt-1">
            Capaian BerAKHLAK Bulan Ini
          </p>
          <div className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-white/95 group-hover:translate-x-0.5 transition-transform">
            Buka Workspace <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <Award className="w-16 h-16 text-white/15 absolute -right-2 -bottom-2 pointer-events-none" />
        </button>

        {/* Card 3: Amber */}
        <button
          type="button"
          onClick={() => {
            const firstPending = BERAKHLAK_VALUES.find(
              (v) => !currentReport?.values?.[v.key]?.driveFileId
            );
            if (firstPending) {
              onQuickOpenValue(activeYear, activeMonth, firstPending);
            } else {
              onOpenPeriod(activeYear, activeMonth);
            }
          }}
          className="group relative overflow-hidden text-left rounded-2xl p-5 text-white bg-gradient-to-br from-amber-500 to-orange-500 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <p className="text-3xl font-bold tabular-nums tracking-tight">
            {remainingCount}
          </p>
          <p className="text-xs font-medium text-amber-50 mt-1">
            Laporan Belum Diunggah
          </p>
          <div className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-white/95 group-hover:translate-x-0.5 transition-transform">
            {remainingCount > 0 ? 'Lanjutkan Isi' : 'Semua Lengkap'}{' '}
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <ClipboardCheck className="w-16 h-16 text-white/15 absolute -right-2 -bottom-2 pointer-events-none" />
        </button>

        {/* Card 4: Slate-900 */}
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('riwayat-laporan');
            el?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="group relative overflow-hidden text-left rounded-2xl p-5 text-white bg-gradient-to-br from-slate-800 to-slate-950 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <p className="text-3xl font-bold tabular-nums tracking-tight">
            {reports.length}
          </p>
          <p className="text-xs font-medium text-slate-300 mt-1">
            Periode Tercatat di Arsip
          </p>
          <div className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-white/95 group-hover:translate-x-0.5 transition-transform">
            Lihat Riwayat <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <Archive className="w-16 h-16 text-white/15 absolute -right-2 -bottom-2 pointer-events-none" />
        </button>
      </div>

      {/* Secondary White Mini-Stat Strip */}
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Ringkasan Kelengkapan Profil & Dokumen
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={onGoToProfile}
            className="text-left bg-white border border-slate-200 rounded-xl p-4 shadow-2xs hover:border-blue-300 transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-[11px] font-medium text-slate-500">Tanda Tangan PNG</p>
              <p className={`text-lg font-bold mt-0.5 ${hasSignature ? 'text-emerald-700' : 'text-amber-600'}`}>
                {hasSignature ? 'Siap Dipakai' : 'Belum Ada'}
              </p>
            </div>
            <PenTool className={`w-6 h-6 shrink-0 ${hasSignature ? 'text-emerald-600' : 'text-amber-500'}`} />
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Folder Drive Bulan Ini</p>
              <p className="text-lg font-bold mt-0.5 text-slate-900">
                {!currentReport?.driveMonthFolderUrl
                  ? 'Belum Dibuat'
                  : currentReport.isPublicShared
                  ? 'Siap ASN'
                  : 'Privat'}
              </p>
            </div>
            {currentReport?.isPublicShared ? (
              <Globe className="w-6 h-6 shrink-0 text-emerald-600" />
            ) : (
              <Lock className="w-6 h-6 shrink-0 text-slate-400" />
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Total Kegiatan Diinput</p>
              <p className="text-lg font-bold mt-0.5 text-slate-900 tabular-nums">
                {totalActivitiesCount} Kegiatan
              </p>
            </div>
            <ClipboardCheck className="w-6 h-6 shrink-0 text-blue-600" />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Bagian / Tugas Utama</p>
              <p className="text-sm font-bold mt-1 text-slate-900 truncate">
                {account.division}
              </p>
            </div>
            <CheckCircle2 className="w-6 h-6 shrink-0 text-slate-400" />
          </div>
        </div>
      </div>

      {/* Main 12-Col Audit Readiness + Quick Flow Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Audit Kesiapan Laporan SKP (matches screenshot Audit Kesiapan Cetak card) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <h2 className="text-base font-bold text-slate-900">
                Audit Kesiapan Laporan SKP {MONTH_DISPLAY_NAMES[activeMonth - 1]} {activeYear}
              </h2>
              <span
                className={`text-xs font-bold tabular-nums px-2.5 py-1 rounded-md ${
                  progressPct === 100
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                }`}
              >
                {progressPct}% Lengkap
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              Pantau kelengkapan 7 laporan BerAKHLAK, tanda tangan PNG, serta status folder Google Drive sebelum menyerahkan link ke Rumah ASN.
            </p>

            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-1.5 tabular-nums">
              <span>{uploadedCount} dari 7 Laporan Terunggah ke Drive</span>
              <span>{progressPct}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-5">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-center">
                <p className="text-2xl font-bold text-emerald-600 tabular-nums">
                  {uploadedCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600 mt-0.5 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Terunggah
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-center">
                <p className="text-2xl font-bold text-amber-600 tabular-nums">
                  {draftCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600 mt-0.5 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Draf Disimpan
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-center">
                <p className="text-2xl font-bold text-blue-600 tabular-nums">
                  {emptyCount}
                </p>
                <p className="text-[11px] font-medium text-slate-600 mt-0.5 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-blue-600" />
                  Belum Diisi
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-center">
                <p className={`text-2xl font-bold tabular-nums ${hasSignature ? 'text-emerald-600' : 'text-red-600'}`}>
                  {hasSignature ? '1' : '0'}
                </p>
                <p className="text-[11px] font-medium text-slate-600 mt-0.5 inline-flex items-center gap-1">
                  <PenTool className="w-3.5 h-3.5 text-slate-500" />
                  TTD PNG
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenPeriod(activeYear, activeMonth)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              Rincian 7 Laporan BerAKHLAK
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {currentReport?.driveMonthFolderUrl && uploadedCount >= 7 && !currentReport.isPublicShared && (
                <button
                  type="button"
                  onClick={() => onRequestShareFolder(currentReport)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                >
                  Bagikan Folder Drive
                </button>
              )}
              {currentReport?.driveMonthFolderUrl && (
                <a
                  href={currentReport.driveMonthFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Buka Folder
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Interactive Checklist Guide */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 mb-1">
              Alur Cepat Pelaporan
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              3 langkah singkat menuju laporan SKP siap Rumah ASN.
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoToProfile}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    hasSignature
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-white'
                  }`}
                >
                  {hasSignature ? '✓' : '1'}
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Siapkan Profil & TTD PNG
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {hasSignature
                      ? 'Tanda tangan sudah siap dipakai di PDF.'
                      : 'Unggah PNG transparan satu kali saja.'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenPeriod(activeYear, activeMonth)}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    uploadedCount >= 7
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 text-white'
                  }`}
                >
                  {uploadedCount >= 7 ? '✓' : '2'}
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Susun 7 Kartu BerAKHLAK
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Pakai bantuan AI cepat, unggah foto bukti, lalu upload ke Drive.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (currentReport?.driveMonthFolderUrl && !currentReport.isPublicShared && uploadedCount >= 7) {
                    onRequestShareFolder(currentReport);
                  } else {
                    onOpenPeriod(activeYear, activeMonth);
                  }
                }}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    currentReport?.isPublicShared
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {currentReport?.isPublicShared ? '✓' : '3'}
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Salin Link ke Rumah ASN
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {currentReport?.isPublicShared
                      ? 'Folder bulan ini siap dibagikan.'
                      : 'Aktifkan izin lihat setelah 7/7 lengkap.'}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Analytics Row (Bar Chart + Donut Progress) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Monthly Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Tren Kelengkapan Laporan ({activeYear})
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Klik bulan untuk membuka
            </span>
          </div>

          <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-44 pt-4">
            {monthlyStats.map((item) => {
              const heightPct = Math.max(8, Math.round((item.done / 7) * 100));
              return (
                <button
                  key={item.month}
                  type="button"
                  onClick={() => onOpenPeriod(activeYear, item.month)}
                  className="group flex flex-col items-center justify-end h-full cursor-pointer"
                  title={`${MONTH_DISPLAY_NAMES[item.month - 1]} ${activeYear}: ${item.done}/7 laporan`}
                >
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 mb-1 opacity-80 group-hover:opacity-100">
                    {item.done > 0 ? item.done : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 ${
                        item.done >= 7
                          ? 'bg-emerald-500 group-hover:bg-emerald-600'
                          : item.isActive
                          ? 'bg-blue-600 group-hover:bg-blue-700'
                          : item.done > 0
                          ? 'bg-sky-400 group-hover:bg-sky-500'
                          : 'bg-slate-200 group-hover:bg-slate-300'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] mt-2 font-medium ${
                      item.isActive ? 'text-blue-600 font-bold' : 'text-slate-500'
                    }`}
                  >
                    {item.short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Donut & Direct Jump to 7 BerAKHLAK Values */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Sebaran 7 Nilai BerAKHLAK
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="12"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={ringRadius}
                  fill="none"
                  stroke={uploadedCount >= 7 ? '#059669' : '#2563eb'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {uploadedCount}/7
                </span>
                <span className="text-[10px] text-slate-500">Selesai</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-1.5">
              {BERAKHLAK_VALUES.map((v) => {
                const done = Boolean(currentReport?.values?.[v.key]?.driveFileId);
                return (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => onQuickOpenValue(activeYear, activeMonth, v)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: done ? v.accentColor : '#cbd5e1' }}
                      />
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {v.index}. {v.title}
                      </span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        done ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {done ? 'Selesai' : 'Isi →'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div
        id="riwayat-laporan"
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Laporan Bulanan
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {reports.length} periode tercatat
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Periode</th>
                <th className="py-3 px-4 text-right tabular-nums">Selesai</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                    Belum ada riwayat laporan. Mulai dengan menekan salah satu kartu BerAKHLAK.
                  </td>
                </tr>
              ) : (
                reports.map((rep) => {
                  const cnt = BERAKHLAK_VALUES.filter((v) =>
                    Boolean(rep.values?.[v.key]?.driveFileId)
                  ).length;
                  const statusLabel =
                    cnt >= 7 ? 'Lengkap' : cnt > 0 ? 'Sebagian' : 'Draf';
                  const statusCls =
                    cnt >= 7
                      ? 'text-emerald-700 font-semibold'
                      : cnt > 0
                      ? 'text-amber-700 font-semibold'
                      : 'text-slate-500';

                  return (
                    <tr key={rep.period} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {MONTH_DISPLAY_NAMES[rep.month - 1]} {rep.year}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {cnt}/7
                      </td>
                      <td className={`py-3 px-4 ${statusCls}`}>{statusLabel}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenPeriod(rep.year, rep.month)}
                            className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Buka
                          </button>
                          {rep.driveMonthFolderUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyLink(
                                    rep.period,
                                    rep.driveMonthFolderUrl!
                                  )
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                              >
                                {copiedPeriod === rep.period ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                Salin Link
                              </button>
                              <a
                                href={rep.driveMonthFolderUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Drive
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
