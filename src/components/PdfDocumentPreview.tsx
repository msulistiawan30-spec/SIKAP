import React, { useState } from 'react';
import {
  DEFAULT_EMBLEM_FALLBACK_URL,
  formatIndonesianDate,
  type BerakhlakMeta,
} from '../lib/constants';
import type {
  ActivityItem,
  InstitutionConfig,
  PhotoEvidence,
  UserAccount,
} from '../lib/types';

interface PdfDocumentPreviewProps {
  institution: InstitutionConfig;
  user: UserAccount;
  signatureDataUrl?: string;
  valueMeta: BerakhlakMeta;
  introParagraph: string;
  activities: ActivityItem[];
  photos: PhotoEvidence[];
  reportDate: string;
}

function SignatureBlock({
  user,
  reportDate,
  signatureDataUrl,
}: {
  user: UserAccount;
  reportDate: string;
  signatureDataUrl?: string;
}) {
  const rawNote = (user.positionNote || '').trim();
  const formattedNote =
    rawNote.length === 0
      ? ''
      : rawNote.startsWith('(') && rawNote.endsWith(')')
      ? rawNote
      : `(${rawNote})`;

  return (
    <div className="mt-8 flex justify-end">
      <div className="w-[260px] text-center text-[12.5px] leading-[1.35] text-black">
        <p>Bojonegoro, {formatIndonesianDate(reportDate)}</p>
        <p className="mt-1">{user.position || 'Pegawai'}</p>
        {formattedNote && <p>{formattedNote}</p>}
        <div className="h-[68px] my-1 flex items-center justify-center">
          {signatureDataUrl ? (
            <img
              src={signatureDataUrl}
              alt="Tanda tangan"
              className="max-h-[64px] max-w-[160px] object-contain"
            />
          ) : (
            <span className="text-[10px] font-sans italic text-slate-400">
              (Tanda tangan PNG belum diunggah)
            </span>
          )}
        </div>
        <p className="font-bold underline uppercase tracking-tight">
          {user.name.trim()}
        </p>
        {user.nip && user.nip.trim().length > 0 && (
          <p className="mt-0.5">NIP. {user.nip.trim()}</p>
        )}
      </div>
    </div>
  );
}

export function PdfDocumentPreview({
  institution,
  user,
  signatureDataUrl,
  valueMeta,
  introParagraph,
  activities,
  photos,
  reportDate,
}: PdfDocumentPreviewProps) {
  const [pageMode, setPageMode] = useState<'all' | 'p1' | 'p2'>('all');

  const logoSrc = institution.logoDataUrl || DEFAULT_EMBLEM_FALLBACK_URL;

  const docRows: { no: number; activityText: string; photo: PhotoEvidence }[] = [];
  let rowIdx = 1;
  for (const act of activities) {
    const matched = photos.filter((p) => p.activityId === act.id);
    for (const ph of matched) {
      docRows.push({
        no: rowIdx++,
        activityText: act.text.trim(),
        photo: ph,
      });
    }
  }

  return (
    <div className="space-y-3">
      {/* Page switcher bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { key: 'all', label: 'Semua Halaman (2)' },
              { key: 'p1', label: 'Halaman 1' },
              { key: 'p2', label: 'Halaman 2' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPageMode(item.key)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                pageMode === item.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">
          Format pratinjau: A4 · Times New Roman
        </span>
      </div>

      {/* Desk backdrop */}
      <div className="bg-slate-200/80 border border-slate-300 rounded-xl p-3 sm:p-6 space-y-6 overflow-x-auto">
        {/* HALAMAN 1 */}
        {(pageMode === 'all' || pageMode === 'p1') && (
          <div
            className="mx-auto bg-white text-black shadow-md border border-slate-300/80 w-full max-w-[720px] px-7 sm:px-12 py-8 sm:py-10"
            style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
          >
            {/* Kop Surat */}
            <div className="flex items-center gap-4 pb-2">
              <div className="w-16 h-20 sm:w-[70px] sm:h-[82px] shrink-0 flex items-center justify-center">
                <img
                  src={logoSrc}
                  alt="Logo Jawa Timur"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="flex-1 text-center leading-snug pr-4">
                <p className="text-sm sm:text-[15px] font-bold tracking-wide">
                  {institution.provinceName}
                </p>
                <p className="text-sm sm:text-[15px] font-bold tracking-wide">
                  {institution.departmentName}
                </p>
                <p className="text-[14px] sm:text-[16px] font-bold">
                  {institution.schoolName}
                </p>
                <p className="text-[11px] sm:text-[12px] mt-0.5">
                  {institution.address}
                </p>
                <p className="text-[11px] sm:text-[12px]">{institution.phone}</p>
              </div>
            </div>

            {/* Garis tebal ganda */}
            <div className="border-t-[3px] border-black mb-[2px]" />
            <div className="border-t border-black mb-7" />

            {/* Judul Nilai */}
            <h2 className="text-center text-sm sm:text-[15px] font-bold uppercase tracking-wide mb-5">
              {valueMeta.title}
            </h2>

            {/* Paragraf Pengantar */}
            <p className="text-[12.5px] sm:text-[13.5px] leading-[1.6] text-justify mb-5">
              {introParagraph.trim() || '(Paragraf pengantar belum diisi)'}
            </p>

            {/* Tabel 1. KEGIATAN */}
            <p className="text-[12.5px] sm:text-[13.5px] font-bold mb-2">
              1.&nbsp;&nbsp;KEGIATAN
            </p>
            <table className="w-full border-collapse text-[12px] sm:text-[12.5px] leading-[1.4]">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-2 text-center font-bold w-[42px]">
                    No.
                  </th>
                  <th className="border border-black px-2.5 py-2 text-center font-bold w-[38%]">
                    Kegiatan
                  </th>
                  <th className="border border-black px-2.5 py-2 text-center font-bold w-[26%]">
                    Output yang dihasilkan
                  </th>
                  <th className="border border-black px-2.5 py-2 text-center font-bold">
                    Tujuan
                  </th>
                </tr>
              </thead>
              <tbody>
                {activities.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="border border-black px-3 py-5 text-center italic text-slate-500"
                    >
                      Belum ada kegiatan diisi.
                    </td>
                  </tr>
                ) : (
                  activities.map((act, idx) => (
                    <tr key={act.id} className="align-top">
                      <td className="border border-black px-2 py-2 text-center">
                        {idx + 1}
                      </td>
                      <td className="border border-black px-2.5 py-2 break-words">
                        {act.text.trim()}
                      </td>
                      <td className="border border-black px-2.5 py-2 break-words">
                        {(act.output || '-').trim()}
                      </td>
                      <td className="border border-black px-2.5 py-2 break-words">
                        {(act.purpose || '-').trim()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <SignatureBlock
              user={user}
              reportDate={reportDate}
              signatureDataUrl={signatureDataUrl}
            />
          </div>
        )}

        {/* HALAMAN 2 */}
        {(pageMode === 'all' || pageMode === 'p2') && (
          <div
            className="mx-auto bg-white text-black shadow-md border border-slate-300/80 w-full max-w-[720px] px-7 sm:px-12 py-8 sm:py-10"
            style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
          >
            <p className="text-[12.5px] sm:text-[13.5px] font-bold mb-2.5">
              2.&nbsp;&nbsp;DOKUMENTASI KEGIATAN
            </p>
            <table className="w-full border-collapse text-[12px] sm:text-[12.5px] leading-[1.4]">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-2 text-center font-bold w-[42px]">
                    No.
                  </th>
                  <th className="border border-black px-2.5 py-2 text-center font-bold w-[36%]">
                    Kegiatan
                  </th>
                  <th className="border border-black px-2.5 py-2 text-center font-bold">
                    Dokumentasi
                  </th>
                </tr>
              </thead>
              <tbody>
                {docRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="border border-black px-3 py-8 text-center italic text-slate-500"
                    >
                      Belum ada foto bukti dokumentasi diunggah pada tab 2.
                    </td>
                  </tr>
                ) : (
                  docRows.map((row) => (
                    <tr key={row.photo.id} className="align-top">
                      <td className="border border-black px-2 py-2 text-center">
                        {row.no}
                      </td>
                      <td className="border border-black px-2.5 py-2 break-words">
                        {row.activityText}
                      </td>
                      <td className="border border-black p-2.5 text-center">
                        <img
                          src={row.photo.dataUrl}
                          alt={row.photo.fileName}
                          className="mx-auto max-h-[240px] w-auto max-w-full object-contain border border-slate-200"
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <SignatureBlock
              user={user}
              reportDate={reportDate}
              signatureDataUrl={signatureDataUrl}
            />
          </div>
        )}
      </div>
    </div>
  );
}
