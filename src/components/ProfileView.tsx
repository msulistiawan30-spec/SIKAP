import React, { useState } from 'react';
import { Upload, Check, Trash2 } from 'lucide-react';
import { compressSignaturePng } from '../lib/imageUtils';
import { saveMySignature, updateMyPositionProfile } from '../lib/firestoreService';
import type { UserAccount } from '../lib/types';

interface ProfileViewProps {
  account: UserAccount;
  signatureDataUrl?: string;
  onProfileUpdated: (nextAccount: UserAccount, nextSignature?: string) => void;
}

export function ProfileView({
  account,
  signatureDataUrl,
  onProfileUpdated,
}: ProfileViewProps) {
  const [position, setPosition] = useState<string>(account.position);
  const [positionNote, setPositionNote] = useState<string>(account.positionNote || '');
  const [sigPreview, setSigPreview] = useState<string>(signatureDataUrl || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [savingSig, setSavingSig] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (position.trim().length < 2) {
      setMessage({ type: 'err', text: 'Jabatan wajib diisi.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await updateMyPositionProfile(account.email, position.trim(), positionNote.trim());
      onProfileUpdated(
        {
          ...account,
          position: position.trim(),
          positionNote: positionNote.trim(),
        },
        sigPreview
      );
      setMessage({ type: 'ok', text: 'Jabatan dan keterangan berhasil diperbarui.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignatureFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSavingSig(true);
    setMessage(null);
    try {
      const compressed = await compressSignaturePng(file);
      await saveMySignature(account.email, compressed.dataUrl);
      setSigPreview(compressed.dataUrl);
      onProfileUpdated({ ...account, hasSignature: true }, compressed.dataUrl);
      setMessage({
        type: 'ok',
        text: 'Tanda tangan PNG tersimpan secara privat dan siap dipasang pada PDF.',
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah tanda tangan PNG.',
      });
    } finally {
      setSavingSig(false);
      e.target.value = '';
    }
  };

  const handleRemoveSignature = async () => {
    setSavingSig(true);
    setMessage(null);
    try {
      await saveMySignature(account.email, '');
      setSigPreview('');
      onProfileUpdated({ ...account, hasSignature: false }, '');
      setMessage({ type: 'ok', text: 'Tanda tangan telah dihapus.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus tanda tangan.',
      });
    } finally {
      setSavingSig(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <p className="text-xs font-medium text-blue-600 mb-1">Profil Pegawai</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Identitas & Tanda Tangan
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Nama dan NIP ditetapkan oleh administrator. Anda dapat memperbarui jabatan, keterangan, dan tanda tangan PNG pribadi Anda.
        </p>
      </div>

      {message && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-sm ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Read-only admin fields + editable position */}
      <form
        onSubmit={handleSavePosition}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Nama Lengkap (dari Admin)
            </label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium">
              {account.name}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              NIP (dari Admin)
            </label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono tabular-nums">
              {account.nip || '-'}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Email Terdaftar
            </label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-600 truncate">
              {account.email}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Bagian / Tugas Utama (dari Admin)
            </label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800">
              {account.division}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Jabatan (pada tanda tangan PDF)
            </label>
            <input
              type="text"
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Keterangan Jabatan
            </label>
            <input
              type="text"
              value={positionNote}
              onChange={(e) => setPositionNote(e.target.value)}
              placeholder="mis. Tenaga Kependidikan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Jabatan'}
          </button>
        </div>
      </form>

      {/* Signature Upload & Live Block Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div className="flex-1">
            <h2 className="text-base font-semibold text-slate-900">
              Tanda Tangan PNG (Privat)
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Unggah tanda tangan berformat PNG dengan latar belakang transparan.
              File ini hanya bisa dibaca oleh akun Anda sendiri dan otomatis ditempel
              pada blok tanda tangan laporan PDF.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 mt-4">
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4" />
                {savingSig ? 'Memproses...' : sigPreview ? 'Ganti PNG' : 'Unggah PNG'}
                <input
                  type="file"
                  accept="image/png"
                  disabled={savingSig}
                  onChange={handleSignatureFile}
                  className="sr-only"
                />
              </label>
              {sigPreview && (
                <button
                  type="button"
                  onClick={() => void handleRemoveSignature()}
                  disabled={savingSig}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Hapus
                </button>
              )}
            </div>
          </div>

          {/* Preview mirroring PDF signature block */}
          <div className="w-full sm:w-64 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs font-serif text-slate-900 shrink-0">
            <p>Bojonegoro, 31 Desember 2026</p>
            <p className="mt-0.5">{position || 'Jabatan'}</p>
            {positionNote && <p>{positionNote}</p>}
            <div className="h-16 my-2 flex items-center">
              {sigPreview ? (
                <img
                  src={sigPreview}
                  alt="Pratinjau tanda tangan"
                  className="max-h-16 max-w-full object-contain"
                />
              ) : (
                <span className="text-[11px] font-sans italic text-slate-400">
                  Belum ada tanda tangan PNG
                </span>
              )}
            </div>
            <p className="font-bold underline">{account.name}</p>
            {account.nip && <p>NIP. {account.nip}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
