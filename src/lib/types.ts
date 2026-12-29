import type { BerakhlakKey } from './constants';

export type UserRole = 'admin' | 'user';
export type AccountStatus = 'active' | 'inactive';
export type MonthlyStatus = 'belum' | 'sebagian' | 'lengkap';

export interface UserAccount {
  email: string;
  name: string;
  nip: string;
  position: string;
  positionNote: string;
  division: string;
  role: UserRole;
  status: AccountStatus;
  hasSignature?: boolean;
  uid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateProfile {
  ownerEmail: string;
  signatureDataUrl?: string;
  introParagraphs?: Partial<Record<BerakhlakKey, string>>;
  updatedAt?: unknown;
}

export interface InstitutionConfig {
  provinceName: string;
  departmentName: string;
  schoolName: string;
  address: string;
  phone: string;
  logoDataUrl?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ActivityItem {
  id: string;
  text: string;
  output: string;
  purpose: string;
  photoCount?: number;
}

export interface PhotoEvidence {
  id: string;
  activityId: string;
  fileName: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ValueReportData {
  introParagraph: string;
  activities: ActivityItem[];
  driveFileId?: string;
  driveFileName?: string;
  driveFileUrl?: string;
  generatedAt?: string;
}

export interface UserMonthlyReport {
  ownerEmail: string;
  period: string;
  year: number;
  month: number;
  reportDate: string;
  driveMainFolderId?: string;
  driveMonthFolderId?: string;
  driveMonthFolderUrl?: string;
  isPublicShared?: boolean;
  values: Partial<Record<BerakhlakKey, ValueReportData>>;
  updatedAt?: unknown;
}

export interface ReportStatusDoc {
  id: string;
  ownerEmail: string;
  ownerName: string;
  period: string;
  year: number;
  month: number;
  completedCount: number;
  completedValues: string[];
  status: MonthlyStatus;
  updatedAt?: unknown;
}
