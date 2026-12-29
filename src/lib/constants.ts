export const BOOTSTRAP_ADMIN_EMAIL = 'msulistiawan30@admin.smk.belajar.id';

export const APP_NAME = 'SIKAP DANDER';
export const APP_TAGLINE = 'Satu Sistem, Terukur, Kontribusi Nyata';
export const SCHOOL_SHORT_NAME = 'SMK Negeri Dander';

export const DEFAULT_INSTITUTION = {
  provinceName: 'PEMERINTAH PROVINSI JAWA TIMUR',
  departmentName: 'DINAS PENDIDIKAN',
  schoolName: 'SEKOLAH MENENGAH KEJURUAN NEGERI DANDER',
  address: 'Jalan KHR. Moh. Rosyid Sumbertlaseh, Dander, Bojonegoro, Jawa Timur 62171',
  phone: 'Telp. (0353) 885211',
  logoDataUrl: '',
};

export const MONTH_FOLDER_NAMES: readonly string[] = [
  '1. JANUARI',
  '2. FEBRUARI',
  '3. MARET',
  '4. APRIL',
  '5. MEI',
  '6. JUNI',
  '7. JULI',
  '8. AGUSTUS',
  '9. SEPTEMBER',
  '10. OKTOBER',
  '11. NOPEMBER',
  '12. DESEMBER',
];

export const MONTH_DISPLAY_NAMES: readonly string[] = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'Nopember',
  'Desember',
];

export const MONTH_SHORT_NAMES: readonly string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nop',
  'Des',
];

export type BerakhlakKey =
  | 'berorientasi_pelayanan'
  | 'akuntabel'
  | 'kompeten'
  | 'harmonis'
  | 'loyal'
  | 'adaptif'
  | 'kolaboratif';

export interface BerakhlakMeta {
  key: BerakhlakKey;
  index: number;
  title: string;
  shortTitle: string;
  accentColor: string;
  description: string;
  isExactFromPrompt: boolean;
  defaultBukuIndukIntro: string;
}

export const BERAKHLAK_VALUES: readonly BerakhlakMeta[] = [
  {
    key: 'berorientasi_pelayanan',
    index: 1,
    title: 'Berorientasi Pelayanan',
    shortTitle: 'Pelayanan',
    accentColor: '#0284c7',
    description: 'Pemberian layanan administrasi data peserta didik yang cepat, akurat, dan transparan.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Nilai Berorientasi Pelayanan dalam Core Values ASN bagi Tenaga Kependidikan pada bagian Buku Induk Siswa berfokus pada pemberian layanan administrasi data peserta didik yang cepat, akurat, dan transparan kepada pihak yang membutuhkan, seperti siswa, wali kelas, guru, dan manajemen sekolah.',
  },
  {
    key: 'akuntabel',
    index: 2,
    title: 'Akuntabel',
    shortTitle: 'Akuntabel',
    accentColor: '#059669',
    description: 'Pengelolaan data peserta didik yang akurat, transparan, dan dapat dipertanggungjawabkan.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Dalam Core Values ASN, Akuntabel berarti bertanggung jawab atas kepercayaan yang diberikan. Bagi Operator Layanan Operasional pada bagian Buku Induk Siswa, akuntabilitas diwujudkan melalui pengelolaan data peserta didik yang akurat, transparan, serta dapat dipertanggungjawabkan sesuai dengan ketentuan administrasi sekolah.',
  },
  {
    key: 'kompeten',
    index: 3,
    title: 'Kompeten',
    shortTitle: 'Kompeten',
    accentColor: '#2563eb',
    description: 'Terus belajar dan mengembangkan kemampuan dalam pengelolaan data dan teknologi informasi.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Nilai Kompeten dalam Core Values ASN menekankan pentingnya terus belajar dan mengembangkan kemampuan dalam melaksanakan tugas. Bagi Operator Layanan Operasional pada bagian Buku Induk Siswa, kompetensi diwujudkan melalui peningkatan kemampuan dalam pengelolaan data peserta didik, pengarsipan administrasi sekolah, serta pemanfaatan teknologi informasi untuk mendukung pelayanan administrasi yang efektif dan akurat.',
  },
  {
    key: 'harmonis',
    index: 4,
    title: 'Harmonis',
    shortTitle: 'Harmonis',
    accentColor: '#0d9488',
    description: 'Saling peduli, menghargai perbedaan, dan menciptakan suasana kerja yang inklusif.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Saling peduli dan menghargai perbedaan di lingkungan sekolah. Menciptakan suasana ruang administrasi yang inklusif. Tidak membeda-bedakan kualitas layanan antara Guru PNS, PPPK, maupun Guru Honorer (GTT). Menjadi penengah jika terjadi konflik kepentingan dan selalu mengedepankan etika komunikasi yang santun. Berkoordinasi dengan baik dalam pekerjaan.',
  },
  {
    key: 'loyal',
    index: 5,
    title: 'Loyal',
    shortTitle: 'Loyal',
    accentColor: '#1e293b',
    description: 'Integritas, dedikasi, kepatuhan pada peraturan, dan menjaga kerahasiaan data.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Nilai Loyal bagi Tenaga Kependidikan pada bagian Buku Induk Siswa diwujudkan melalui integritas, dedikasi, kepatuhan pada peraturan, serta menjaga kerahasiaan data peserta didik dan nama baik instansi.',
  },
  {
    key: 'adaptif',
    index: 6,
    title: 'Adaptif',
    shortTitle: 'Adaptif',
    accentColor: '#d97706',
    description: 'Mampu beradaptasi dengan perubahan regulasi pendidikan dan digitalisasi data.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Seorang operator layanan operasional pada bagian Buku Induk Siswa dituntut mampu beradaptasi dengan perubahan regulasi administrasi pendidikan, sistem digitalisasi data, serta kebutuhan layanan informasi peserta didik. Adaptif berarti mampu menyesuaikan prosedur kerja dengan perkembangan sistem pendataan (baik manual maupun berbasis aplikasi), serta memastikan akurasi dan keamanan data siswa.',
  },
  {
    key: 'kolaboratif',
    index: 7,
    title: 'Kolaboratif',
    shortTitle: 'Kolaboratif',
    accentColor: '#4f46e5',
    description: 'Kerja sama dengan wali kelas, guru BK, kurikulum, operator Dapodik, dan tata usaha.',
    isExactFromPrompt: true,
    defaultBukuIndukIntro:
      'Nilai Kolaboratif bagi Tenaga Kependidikan pada bagian Buku Induk Siswa diwujudkan melalui kerja sama dengan wali kelas, guru BK, kurikulum, operator Dapodik, dan tata usaha agar data peserta didik akurat.',
  },
];

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const BASE_URL = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

export const EAST_JAVA_LOGO_URL = `${BASE_URL}/assets/aistudio/East_Java_Province_Emblem_-_Colored_-_2048x2048_-_zonalogo.com__1__78e98346.png`;
export const SCHOOL_LOGO_URL = `${BASE_URL}/assets/aistudio/WhatsApp_Image_2026-11-04_at_10.39.02_fdf0f0d7.png`;
export const DEFAULT_EMBLEM_FALLBACK_URL = EAST_JAVA_LOGO_URL;
export const CAMPUS_HERO_URL = `${BASE_URL}/src/assets/images/smkn_dander_campus_1798512134034.jpg`;

// Field max lengths synced with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  NAME_MAX: 120,
  NIP_MAX: 40,
  POSITION_MAX: 120,
  POSITION_NOTE_MAX: 200,
  DIVISION_MAX: 160,
  EMAIL_MAX: 160,
  LOGO_DATAURL_MAX: 350000,
  SIGNATURE_DATAURL_MAX: 350000,
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function formatPeriodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getLastDayOfMonth(year: number, month: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function formatIndonesianDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = MONTH_DISPLAY_NAMES[monthIdx] ?? '';
  return `${day} ${monthName} ${year}`;
}

export function isBukuIndukDivision(division: string): boolean {
  return division.toLowerCase().includes('buku induk');
}

export function getDrivePdfFileName(valueIndex: number, valueTitle: string, userName: string): string {
  return `${valueIndex}. Laporan Kegiatan ${valueTitle} ${userName.trim()}.pdf`;
}

export function getDriveMainFolderName(year: number, userName: string): string {
  return `SKP ${year} ${userName.trim()}`;
}

export function getDriveMonthFolderName(month: number): string {
  return MONTH_FOLDER_NAMES[month - 1] ?? `${month}`;
}
