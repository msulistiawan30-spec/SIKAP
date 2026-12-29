import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  Upload,
  Search,
  RefreshCw,
  Check,
  X,
  Shield,
  Info,
} from 'lucide-react';
import {
  DEFAULT_EMBLEM_FALLBACK_URL,
  MONTH_DISPLAY_NAMES,
  formatPeriodKey,
  normalizeEmail,
} from '../lib/constants';
import {
  createUserByAdmin,
  deleteUserByAdmin,
  listAllUsers,
  listStatusesForPeriodByAdmin,
  saveInstitutionConfig,
  toggleUserStatusByAdmin,
  updateUserByAdmin,
} from '../lib/firestoreService';
import { compressLogoImage } from '../lib/imageUtils';
import type {
  InstitutionConfig,
  ReportStatusDoc,
  UserAccount,
  UserRole,
} from '../lib/types';
import { ConfirmModal } from './ConfirmModal';

interface AdminDashboardProps {
  currentAdmin: UserAccount;
  institution: InstitutionConfig;
  onInstitutionUpdated: (next: InstitutionConfig) => void;
}

type AdminTab = 'status' | 'users' | 'kop';

interface UserFormState {
  email: string;
  name: string;
  nip: string;
  position: string;
  positionNote: string;
  division: string;
  role: UserRole;
  status: 'active' | 'inactive';
}

const EMPTY_FORM: UserFormState = {
  email: '',
  name: '',
  nip: '',
  position: '',
  positionNote: 'Tenaga Kependidikan',
  division: 'Buku Induk Siswa',
  role: 'user',
  status: 'active',
};

export function AdminDashboard({
  currentAdmin,
  institution,
  onInstitutionUpdated,
}: AdminDashboardProps) {
  const now = new Date();
  const [tab, setTab] = useState<AdminTab>('status');
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [statuses, setStatuses] = useState<ReportStatusDoc[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'belum' | 'sebagian' | 'lengkap'>('all');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // User modal state
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [savingUser, setSavingUser] = useState<boolean>(false);

  // Confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Kop / Logo state
  const [kopForm, setKopForm] = useState<InstitutionConfig>(institution);
  const [savingKop, setSavingKop] = useState<boolean>(false);

  const periodKey = formatPeriodKey(selectedYear, selectedMonth);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userList, statusList] = await Promise.all([
        listAllUsers(),
        listStatusesForPeriodByAdmin(periodKey),
      ]);
      setUsers(userList);
      setStatuses(statusList);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data administrator.',
      });
    } finally {
      setLoading(false);
    }
  }, [periodKey]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setKopForm(institution);
  }, [institution]);

  const statusMap = new Map<string, ReportStatusDoc>();
  for (const s of statuses) {
    statusMap.set(normalizeEmail(s.ownerEmail), s);
  }

  const activeUsers = users.filter((u) => u.status === 'active');
  let countLengkap = 0;
  let countSebagian = 0;
  let countBelum = 0;

  for (const u of activeUsers) {
    const st = statusMap.get(normalizeEmail(u.email));
    if (!st || st.status === 'belum') countBelum += 1;
    else if (st.status === 'sebagian') countSebagian += 1;
    else if (st.status === 'lengkap') countLengkap += 1;
  }

  const filteredStatusUsers = activeUsers.filter((u) => {
    const st = statusMap.get(normalizeEmail(u.email));
    const currentStatus = st?.status ?? 'belum';
    if (statusFilter !== 'all' && currentStatus !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredDirectoryUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.nip.toLowerCase().includes(q) ||
      u.division.toLowerCase().includes(q)
    );
  });

  const openAddUser = () => {
    setEditingEmail(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setFeedback(null);
  };

  const openEditUser = (u: UserAccount) => {
    setEditingEmail(u.email);
    setForm({
      email: u.email,
      name: u.name,
      nip: u.nip,
      position: u.position,
      positionNote: u.positionNote,
      division: u.division,
      role: u.role,
      status: u.status,
    });
    setFormOpen(true);
    setFeedback(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailNorm = normalizeEmail(form.email);
    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      setFeedback({ type: 'err', text: 'Masukkan alamat email Gmail yang valid.' });
      return;
    }
    if (form.name.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (form.position.trim().length < 2 || form.division.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Jabatan dan bagian/tugas wajib diisi.' });
      return;
    }

    setSavingUser(true);
    try {
      if (editingEmail) {
        await updateUserByAdmin(editingEmail, {
          name: form.name,
          nip: form.nip,
          position: form.position,
          positionNote: form.positionNote,
          division: form.division,
          role: form.role,
          status: form.status,
        });
        setFeedback({ type: 'ok', text: `Data ${form.name} berhasil diperbarui.` });
      } else {
        await createUserByAdmin({
          ...form,
          email: emailNorm,
        });
        setFeedback({
          type: 'ok',
          text: `Akun ${form.name} (${emailNorm}) berhasil ditambahkan.`,
        });
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data pegawai.',
      });
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleStatus = async (u: UserAccount) => {
    const next = u.status === 'active' ? 'inactive' : 'active';
    try {
      await toggleUserStatusByAdmin(u.email, next);
      setFeedback({
        type: 'ok',
        text: `Status ${u.name} diubah menjadi ${next === 'active' ? 'Aktif' : 'Nonaktif'}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengubah status user.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteUserByAdmin(deleteTarget.email);
      setFeedback({ type: 'ok', text: `Akun ${deleteTarget.name} telah dihapus.` });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus akun pegawai.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressLogoImage(file);
      setKopForm((prev) => ({ ...prev, logoDataUrl: compressed.dataUrl }));
      setFeedback({
        type: 'ok',
        text: 'Logo berhasil dimuat. Klik "Simpan Kop & Logo" untuk menerapkan ke seluruh PDF.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses file logo.',
      });
    }
    e.target.value = '';
  };

  const handleSaveKop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKop(true);
    try {
      await saveInstitutionConfig(kopForm, currentAdmin.email);
      onInstitutionUpdated(kopForm);
      setFeedback({ type: 'ok', text: 'Pengaturan kop surat & logo berhasil disimpan.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kop surat.',
      });
    } finally {
      setSavingKop(false);
    }
  };

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-600 mb-1">Panel Administrator</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Pemantauan & Kelola Pegawai
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Administrator hanya memantau status laporan bulanan — Drive, foto, dan isi laporan pegawai bersifat privat.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'status'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Status Bulanan
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'users'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar User ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('kop')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'kop'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kop & Logo
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Modern Executive KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-slate-800 to-slate-950 shadow-sm">
          <p className="text-xs font-medium text-slate-300">Total User</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{users.length}</p>
        </div>
        <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-blue-600 to-cyan-600 shadow-sm">
          <p className="text-xs font-medium text-blue-100">User Aktif</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{activeUsers.length}</p>
        </div>
        <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-emerald-500 to-teal-600 shadow-sm">
          <p className="text-xs font-medium text-emerald-50">Lengkap (7/7)</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{countLengkap}</p>
        </div>
        <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-amber-500 to-orange-500 shadow-sm">
          <p className="text-xs font-medium text-amber-50">Sebagian (1–6)</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{countSebagian}</p>
        </div>
        <div className="rounded-2xl p-4 text-white bg-gradient-to-br from-rose-500 to-red-600 shadow-sm col-span-2 md:col-span-1">
          <p className="text-xs font-medium text-rose-50">Belum Mulai</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{countBelum}</p>
        </div>
      </div>

      {/* TAB 1: Status Laporan per Bulan */}
      {tab === 'status' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                aria-label="Pilih bulan"
              >
                {MONTH_DISPLAY_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {idx + 1}. {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums"
                aria-label="Pilih tahun"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'lengkap', 'sebagian', 'belum'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {key === 'all' ? 'Semua' : key}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama atau bagian..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadData()}
                className="p-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                title="Muat ulang status"
                aria-label="Muat ulang status"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Pegawai</th>
                  <th className="py-3 px-4">Bagian / Tugas</th>
                  <th className="py-3 px-4 text-right tabular-nums">Progres</th>
                  <th className="py-3 px-4">Status Bulan Ini</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                      Memuat status laporan...
                    </td>
                  </tr>
                ) : filteredStatusUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                      Tidak ada pegawai aktif yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredStatusUsers.map((u) => {
                    const st = statusMap.get(normalizeEmail(u.email));
                    const count = st?.completedCount ?? 0;
                    const label =
                      st?.status === 'lengkap'
                        ? 'Lengkap'
                        : st?.status === 'sebagian'
                        ? 'Sebagian'
                        : 'Belum';
                    const textColor =
                      st?.status === 'lengkap'
                        ? 'text-emerald-700 font-medium'
                        : st?.status === 'sebagian'
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-500';
                    return (
                      <tr key={u.email} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <p>{u.division}</p>
                          <p className="text-xs text-slate-500">{u.position}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {count}/7
                        </td>
                        <td className={`py-3 px-4 ${textColor}`}>{label}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Kelola User */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, NIP, bagian..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="button"
              onClick={openAddUser}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Pegawai
            </button>
          </div>

          <div className="px-4 sm:px-5 py-2.5 bg-blue-50/70 border-b border-blue-100 flex items-start gap-2 text-xs text-slate-700">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Jika pengguna baru mengalami{' '}
              <span className="font-semibold">Error 403: access_denied</span> saat
              login Google, tambahkan email tersebut ke daftar{' '}
              <span className="font-semibold">Test users</span> (atau ubah status
              aplikasi ke <span className="font-semibold">In production</span>) di{' '}
              <a
                href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0766510169"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-600 hover:underline"
              >
                Google Cloud Console
              </a>
              .
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama & Email</th>
                  <th className="py-3 px-4">NIP</th>
                  <th className="py-3 px-4">Jabatan & Bagian</th>
                  <th className="py-3 px-4">Peran & Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDirectoryUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                      Belum ada data pegawai. Klik &quot;Tambah Pegawai&quot; untuk mendaftarkan akun Gmail.
                    </td>
                  </tr>
                ) : (
                  filteredDirectoryUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                        {u.nip || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <p>{u.position}</p>
                        <p className="text-xs text-slate-500">{u.division}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-medium text-slate-800">
                          {u.role === 'admin' ? 'Admin' : 'Pegawai'}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span
                          className={
                            u.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {u.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            className="p-2 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                            title="Ubah data"
                            aria-label={`Ubah ${u.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            className="p-2 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer"
                            title={u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                            aria-label={
                              u.status === 'active'
                                ? `Nonaktifkan ${u.name}`
                                : `Aktifkan ${u.name}`
                            }
                          >
                            {u.status === 'active' ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Hapus akun"
                            aria-label={`Hapus ${u.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Kop & Logo */}
      {tab === 'kop' && (
        <form
          onSubmit={handleSaveKop}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6"
        >
          <div className="flex flex-col sm:flex-row items-start gap-6">
            <div className="shrink-0">
              <div className="w-24 h-28 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                <img
                  src={kopForm.logoDataUrl || DEFAULT_EMBLEM_FALLBACK_URL}
                  alt="Pratinjau logo kop surat"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <label className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Unggah Logo Jatim
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex-1 grid sm:grid-cols-2 gap-4 w-full">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Baris 1 (Pemerintah Provinsi)
                </label>
                <input
                  type="text"
                  required
                  value={kopForm.provinceName}
                  onChange={(e) =>
                    setKopForm({ ...kopForm, provinceName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Baris 2 (Dinas)
                </label>
                <input
                  type="text"
                  required
                  value={kopForm.departmentName}
                  onChange={(e) =>
                    setKopForm({ ...kopForm, departmentName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Baris 3 (Nama Sekolah)
                </label>
                <input
                  type="text"
                  required
                  value={kopForm.schoolName}
                  onChange={(e) =>
                    setKopForm({ ...kopForm, schoolName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={kopForm.address}
                  onChange={(e) => setKopForm({ ...kopForm, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telepon
                </label>
                <input
                  type="text"
                  required
                  value={kopForm.phone}
                  onChange={(e) => setKopForm({ ...kopForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              Logo Jawa Timur otomatis terpasang pada seluruh halaman 1 PDF laporan SKP pegawai.
            </p>
            <button
              type="submit"
              disabled={savingKop}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              {savingKop ? 'Menyimpan...' : 'Simpan Kop & Logo'}
            </button>
          </div>
        </form>
      )}

      {/* Modal Tambah / Ubah User */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveUser}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                {editingEmail ? 'Ubah Data Pegawai' : 'Tambah Pegawai Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid sm:grid-cols-2 gap-4 max-h-[75vh] overflow-y-auto">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Gmail Pribadi
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingEmail)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nama.pegawai@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap (beserta gelar)
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nama Lengkap, S.Pd."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NIP (opsional untuk non-ASN)
                </label>
                <input
                  type="text"
                  value={form.nip}
                  onChange={(e) => setForm({ ...form, nip: e.target.value })}
                  placeholder="19850101 201001 1 001"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jabatan
                </label>
                <input
                  type="text"
                  required
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  placeholder="Pengadministrasi Kesiswaan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan Jabatan (tanda tangan)
                </label>
                <input
                  type="text"
                  value={form.positionNote}
                  onChange={(e) => setForm({ ...form, positionNote: e.target.value })}
                  placeholder="Tenaga Kependidikan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Bagian / Tugas Utama
                </label>
                <input
                  type="text"
                  required
                  value={form.division}
                  onChange={(e) => setForm({ ...form, division: e.target.value })}
                  placeholder="Buku Induk Siswa"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Jika berisi &quot;Buku Induk Siswa&quot;, paragraf pengantar otomatis memakai templat baku sekolah.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Peran Akses
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="user">Pegawai</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status Akun
                </label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as 'active' | 'inactive',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-t border-slate-100">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Shield className="w-3.5 h-3.5" />
                Hanya admin
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {savingUser ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Akun Pegawai?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name}" (${deleteTarget?.email}) dari daftar pegawai aktif? Pengguna tersebut tidak akan bisa masuk lagi ke aplikasi. File PDF yang sudah tersimpan di Drive pribadi mereka tetap aman.`}
        confirmLabel="Hapus Akun"
        variant="danger"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
