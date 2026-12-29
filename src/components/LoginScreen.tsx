import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  ExternalLink,
  FileText,
  HardDrive,
  Info,
  Layers,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import {
  APP_NAME,
  APP_TAGLINE,
  CAMPUS_HERO_URL,
  DEFAULT_INSTITUTION,
  EAST_JAVA_LOGO_URL,
  SCHOOL_LOGO_URL,
  SCHOOL_SHORT_NAME,
} from '../lib/constants';

interface LoginScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
  suggestNewTab?: boolean;
}

const FEATURES = [
  {
    icon: FileText,
    title: 'Laporan SKP A4 Standar',
    description:
      'Format Times New Roman lengkap dengan kop dinas, tabel kegiatan, halaman dokumentasi, dan tanda tangan PNG.',
  },
  {
    icon: HardDrive,
    title: 'Arsip Google Drive Pribadi',
    description:
      'Seluruh berkas PDF tersusun rapi per tahun dan bulan langsung di akun Google Drive masing-masing pegawai.',
  },
  {
    icon: Layers,
    title: '7 Nilai Dasar ASN BerAKHLAK',
    description:
      'Dilengkapi saran kegiatan berbeda tiap bulan, deteksi kemiripan laporan, serta perumusan output dan tujuan.',
  },
] as const;

export function LoginScreen({
  onSignIn,
  isSigningIn,
  errorMessage,
  suggestNewTab = false,
}: LoginScreenProps) {
  const [jatimError, setJatimError] = useState(false);
  const [schoolError, setSchoolError] = useState(false);
  const currentYear = new Date().getFullYear();
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="min-h-screen bg-[#061121] flex items-center justify-center p-4 sm:p-6 lg:p-10 relative overflow-hidden">
      {/* Subtle architectural grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, #93c5fd 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Centered split card */}
      <div className="relative z-10 w-full max-w-[1140px] rounded-2xl overflow-hidden shadow-2xl shadow-black/45 border border-slate-800/80 bg-white grid lg:grid-cols-12 items-stretch">
        {/* Left dark institutional showcase */}
        <div className="relative lg:col-span-6 bg-slate-900 text-white p-7 sm:p-10 lg:p-11 flex flex-col justify-between overflow-hidden">
          <img
            src={CAMPUS_HERO_URL}
            alt="Lingkungan SMK Negeri Dander"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.12]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a1c36]/95 via-slate-900/95 to-[#061121]"
          />

          <div className="relative z-10">
            {/* Emblem lockup tiles */}
            <div className="flex items-center gap-3 mb-7">
              <div className="w-13 h-13 rounded-xl bg-white/10 border border-white/15 p-1.5 flex items-center justify-center shrink-0">
                {jatimError ? (
                  <ShieldCheck className="w-6 h-6 text-sky-400" />
                ) : (
                  <img
                    src={EAST_JAVA_LOGO_URL}
                    alt="Logo Provinsi Jawa Timur"
                    referrerPolicy="no-referrer"
                    onError={() => setJatimError(true)}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>
              <div className="w-13 h-13 rounded-xl bg-white/10 border border-white/15 p-1.5 flex items-center justify-center shrink-0">
                {schoolError ? (
                  <Building2 className="w-6 h-6 text-sky-400" />
                ) : (
                  <img
                    src={SCHOOL_LOGO_URL}
                    alt="Logo SMK Negeri Dander"
                    referrerPolicy="no-referrer"
                    onError={() => setSchoolError(true)}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-sky-400 mb-2">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>{DEFAULT_INSTITUTION.departmentName} JAWA TIMUR</span>
            </div>

            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {APP_NAME}
            </h1>

            <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-md">
              {APP_TAGLINE}. Sistem pembuat laporan SKP bulanan berbasis nilai
              dasar ASN BerAKHLAK untuk pegawai {SCHOOL_SHORT_NAME}.
            </p>

            {/* Unboxed institutional metadata row */}
            <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300 tabular-nums">
              <span>NPSN: 20541259</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>Jenjang: SMK</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>7 Nilai BerAKHLAK</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>Tahun {currentYear}</span>
            </div>

            {/* Feature list */}
            <div className="mt-7 space-y-5">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-400/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-5 h-5 text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-white leading-snug">
                      {title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-300/90 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Left footer contact details */}
          <div className="relative z-10 mt-8 pt-5 border-t border-white/10 space-y-2 text-xs text-slate-300/90">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span>{DEFAULT_INSTITUTION.address}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="tabular-nums">{DEFAULT_INSTITUTION.phone}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Bojonegoro, Jawa Timur</span>
            </div>
          </div>
        </div>

        {/* Right clean white sign-in portal */}
        <div className="lg:col-span-6 bg-white p-7 sm:p-10 lg:p-12 flex flex-col justify-between">
          <div className="flex-1 flex flex-col justify-center max-w-md w-full mx-auto">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 mb-3 self-start">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Autentikasi Pegawai Terdaftar</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Masuk ke Portal
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Gunakan akun Gmail pribadi yang telah didaftarkan administrator
              sekolah untuk menyusun dan mengunggah laporan SKP bulanan Anda.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 mt-5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span className="leading-snug">{errorMessage}</span>
                </div>
                {suggestNewTab && (
                  <div className="pl-6">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100/60 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      Buka di Tab Baru
                    </a>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="mt-7 w-full min-h-[52px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold text-sm flex items-center justify-center gap-3 shadow-sm shadow-blue-600/20 transition-all duration-150 cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="w-7 h-7 rounded-md bg-white flex items-center justify-center shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              </span>
              <span className="whitespace-nowrap">
                {isSigningIn ? 'Memverifikasi akun...' : 'Masuk dengan Google'}
              </span>
              {!isSigningIn && (
                <ArrowRight className="w-4 h-4 shrink-0 ml-0.5" />
              )}
            </button>

            {/* Google Drive scope info box */}
            <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4 text-slate-700" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  Izin Google Drive Terbatas
                </p>
                <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                  Aplikasi hanya membuat folder dan mengelola file PDF laporan
                  SKP milik Anda sendiri tanpa mengakses berkas lain.
                </p>
              </div>
            </div>

            {/* Security policy note */}
            <div className="mt-5 flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed">
              <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>
                Akses portal dibatasi untuk Administrator dan Pegawai aktif{' '}
                {SCHOOL_SHORT_NAME} yang terdaftar. Tanpa login aktif, tidak ada
                halaman maupun data yang dapat dibuka.
              </p>
            </div>
          </div>

          {/* Right footer */}
          <div className="mt-8 pt-5 border-t border-slate-100 text-center text-xs text-slate-500 space-y-1">
            <p>
              © 2026 <span className="font-semibold text-slate-900">SMKN DANDER</span> • Seluruh Hak Cipta Dilindungi
            </p>
            <p>
              Build &amp; Powered by{' '}
              <span className="font-semibold text-blue-600">
                M. Eko Haris Sulistiawan, S.Sos
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
