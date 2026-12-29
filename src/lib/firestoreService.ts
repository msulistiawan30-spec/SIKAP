import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_INSTITUTION,
  LIMITS,
  normalizeEmail,
  type BerakhlakKey,
} from './constants';
import type {
  InstitutionConfig,
  MonthlyStatus,
  PhotoEvidence,
  ReportStatusDoc,
  UserAccount,
  UserMonthlyReport,
  UserPrivateProfile,
} from './types';

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function getUserAccount(email: string): Promise<UserAccount | null> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', emailKey));
    if (!snap.exists()) return null;
    return snap.data() as UserAccount;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureBootstrapAdminAccount(user: User): Promise<UserAccount> {
  const emailKey = normalizeEmail(user.email || '');
  const existing = await getUserAccount(emailKey);
  if (existing) {
    if (!existing.uid && user.uid) {
      await updateDoc(doc(db, 'users', emailKey), {
        uid: user.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return existing;
  }

  const newAdmin: UserAccount = {
    email: emailKey,
    name: clampStr(user.displayName || 'Administrator SIKAP', LIMITS.NAME_MAX),
    nip: '',
    position: 'Administrator',
    positionNote: 'Tenaga Kependidikan',
    division: 'Buku Induk Siswa',
    role: 'admin',
    status: 'active',
    hasSignature: false,
    uid: user.uid,
  };

  const path = `users/${emailKey}`;
  try {
    await setDoc(doc(db, 'users', emailKey), {
      ...newAdmin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newAdmin;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function linkUserUidOnLogin(email: string, uid: string): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    await updateDoc(doc(db, 'users', emailKey), {
      uid: clampStr(uid, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return normalizeEmail(email) === BOOTSTRAP_ADMIN_EMAIL;
}

export async function listAllUsers(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserAccount)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createUserByAdmin(input: {
  email: string;
  name: string;
  nip: string;
  position: string;
  positionNote: string;
  division: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
}): Promise<void> {
  const emailKey = normalizeEmail(input.email);
  const path = `users/${emailKey}`;
  try {
    await setDoc(doc(db, 'users', emailKey), {
      email: emailKey,
      name: clampStr(input.name, LIMITS.NAME_MAX),
      nip: clampStr(input.nip, LIMITS.NIP_MAX),
      position: clampStr(input.position, LIMITS.POSITION_MAX),
      positionNote: clampStr(input.positionNote, LIMITS.POSITION_NOTE_MAX),
      division: clampStr(input.division, LIMITS.DIVISION_MAX),
      role: input.role,
      status: input.status,
      hasSignature: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserByAdmin(
  email: string,
  input: {
    name: string;
    nip: string;
    position: string;
    positionNote: string;
    division: string;
    role: 'admin' | 'user';
    status: 'active' | 'inactive';
  }
): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    await updateDoc(doc(db, 'users', emailKey), {
      name: clampStr(input.name, LIMITS.NAME_MAX),
      nip: clampStr(input.nip, LIMITS.NIP_MAX),
      position: clampStr(input.position, LIMITS.POSITION_MAX),
      positionNote: clampStr(input.positionNote, LIMITS.POSITION_NOTE_MAX),
      division: clampStr(input.division, LIMITS.DIVISION_MAX),
      role: input.role,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleUserStatusByAdmin(
  email: string,
  newStatus: 'active' | 'inactive'
): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    await updateDoc(doc(db, 'users', emailKey), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserByAdmin(email: string): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'users', emailKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateMyPositionProfile(
  email: string,
  position: string,
  positionNote: string
): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `users/${emailKey}`;
  try {
    await updateDoc(doc(db, 'users', emailKey), {
      position: clampStr(position, LIMITS.POSITION_MAX),
      positionNote: clampStr(positionNote, LIMITS.POSITION_NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getMyPrivateProfile(
  email: string
): Promise<UserPrivateProfile | null> {
  const emailKey = normalizeEmail(email);
  const path = `userProfiles/${emailKey}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', emailKey));
    if (!snap.exists()) return null;
    return snap.data() as UserPrivateProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveMySignature(
  email: string,
  signatureDataUrl: string
): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `userProfiles/${emailKey}`;
  try {
    const ref = doc(db, 'userProfiles', emailKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        signatureDataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerEmail: emailKey,
        signatureDataUrl,
        introParagraphs: {},
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'users', emailKey), {
      hasSignature: Boolean(signatureDataUrl),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveMyCustomIntro(
  email: string,
  valueKey: BerakhlakKey,
  paragraph: string
): Promise<void> {
  const emailKey = normalizeEmail(email);
  const path = `userProfiles/${emailKey}`;
  try {
    const ref = doc(db, 'userProfiles', emailKey);
    const snap = await getDoc(ref);
    const existingIntros = snap.exists()
      ? (snap.data() as UserPrivateProfile).introParagraphs ?? {}
      : {};
    const updatedIntros = {
      ...existingIntros,
      [valueKey]: paragraph.trim().slice(0, 1200),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        introParagraphs: updatedIntros,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerEmail: emailKey,
        introParagraphs: updatedIntros,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getInstitutionConfig(): Promise<InstitutionConfig> {
  const path = 'appConfig/institution';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'institution'));
    if (!snap.exists()) {
      return { ...DEFAULT_INSTITUTION };
    }
    return {
      ...DEFAULT_INSTITUTION,
      ...(snap.data() as InstitutionConfig),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveInstitutionConfig(
  config: Partial<InstitutionConfig>,
  adminEmail: string
): Promise<void> {
  const path = 'appConfig/institution';
  try {
    const current = await getInstitutionConfig();
    const payload: Record<string, unknown> = {
      provinceName: clampStr(config.provinceName ?? current.provinceName, 120),
      departmentName: clampStr(config.departmentName ?? current.departmentName, 120),
      schoolName: clampStr(config.schoolName ?? current.schoolName, 150),
      address: clampStr(config.address ?? current.address, 220),
      phone: clampStr(config.phone ?? current.phone, 80),
      updatedBy: normalizeEmail(adminEmail),
      updatedAt: serverTimestamp(),
    };
    const logo = config.logoDataUrl ?? current.logoDataUrl;
    if (logo) {
      payload.logoDataUrl = logo.slice(0, LIMITS.LOGO_DATAURL_MAX);
    }
    await setDoc(doc(db, 'appConfig', 'institution'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getMonthlyReport(
  email: string,
  period: string
): Promise<UserMonthlyReport | null> {
  const emailKey = normalizeEmail(email);
  const path = `userReports/${emailKey}/months/${period}`;
  try {
    const snap = await getDoc(doc(db, 'userReports', emailKey, 'months', period));
    if (!snap.exists()) return null;
    return snap.data() as UserMonthlyReport;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listMyMonthlyReports(email: string): Promise<UserMonthlyReport[]> {
  const emailKey = normalizeEmail(email);
  const path = `userReports/${emailKey}/months`;
  try {
    const q = query(collection(db, 'userReports', emailKey, 'months'), limit(36));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserMonthlyReport)
      .sort((a, b) => b.period.localeCompare(a.period));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMonthlyReport(
  report: UserMonthlyReport
): Promise<void> {
  const emailKey = normalizeEmail(report.ownerEmail);
  const path = `userReports/${emailKey}/months/${report.period}`;
  const ref = doc(db, 'userReports', emailKey, 'months', report.period);

  const sanitized: Record<string, unknown> = {
    ownerEmail: emailKey,
    period: report.period,
    year: report.year,
    month: report.month,
    reportDate: report.reportDate,
    values: report.values,
    updatedAt: serverTimestamp(),
  };

  if (report.driveMainFolderId) {
    sanitized.driveMainFolderId = report.driveMainFolderId.slice(0, 128);
  }
  if (report.driveMonthFolderId) {
    sanitized.driveMonthFolderId = report.driveMonthFolderId.slice(0, 128);
  }
  if (report.driveMonthFolderUrl) {
    sanitized.driveMonthFolderUrl = report.driveMonthFolderUrl.slice(0, 300);
  }
  if (typeof report.isPublicShared === 'boolean') {
    sanitized.isPublicShared = report.isPublicShared;
  }

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const updatePayload: Record<string, unknown> = {
        reportDate: report.reportDate,
        values: report.values,
        updatedAt: serverTimestamp(),
      };
      if (report.driveMainFolderId) updatePayload.driveMainFolderId = report.driveMainFolderId.slice(0, 128);
      if (report.driveMonthFolderId) updatePayload.driveMonthFolderId = report.driveMonthFolderId.slice(0, 128);
      if (report.driveMonthFolderUrl) updatePayload.driveMonthFolderUrl = report.driveMonthFolderUrl.slice(0, 300);
      if (typeof report.isPublicShared === 'boolean') updatePayload.isPublicShared = report.isPublicShared;
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, sanitized);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertReportStatus(input: {
  ownerEmail: string;
  ownerName: string;
  period: string;
  year: number;
  month: number;
  completedValues: string[];
}): Promise<void> {
  const emailKey = normalizeEmail(input.ownerEmail);
  const statusId = `${emailKey}__${input.period}`;
  const path = `reportStatuses/${statusId}`;
  const ref = doc(db, 'reportStatuses', statusId);

  const uniqueValues = Array.from(new Set(input.completedValues)).slice(0, 7);
  const count = uniqueValues.length;
  const status: MonthlyStatus =
    count >= 7 ? 'lengkap' : count > 0 ? 'sebagian' : 'belum';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ownerName: clampStr(input.ownerName, LIMITS.NAME_MAX),
        completedCount: count,
        completedValues: uniqueValues,
        status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerEmail: emailKey,
        ownerName: clampStr(input.ownerName, LIMITS.NAME_MAX),
        period: input.period,
        year: input.year,
        month: input.month,
        completedCount: count,
        completedValues: uniqueValues,
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listStatusesForPeriodByAdmin(
  period: string
): Promise<ReportStatusDoc[]> {
  const path = 'reportStatuses';
  try {
    const q = query(
      collection(db, path),
      where('period', '==', period),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ReportStatusDoc, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listReportPhotos(
  email: string,
  period: string,
  valueKey: BerakhlakKey
): Promise<PhotoEvidence[]> {
  const emailKey = normalizeEmail(email);
  const path = `userReports/${emailKey}/months/${period}/photos`;
  try {
    const q = query(
      collection(db, 'userReports', emailKey, 'months', period, 'photos'),
      where('valueKey', '==', valueKey),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Partial<PhotoEvidence>;
      return {
        id: String(raw.id || d.id),
        activityId: String(raw.activityId || ''),
        fileName: String(raw.fileName || 'foto.jpg'),
        dataUrl: String(raw.dataUrl || ''),
        width: Number(raw.width || 1),
        height: Number(raw.height || 1),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function syncReportPhotos(params: {
  email: string;
  period: string;
  valueKey: BerakhlakKey;
  previousIds: string[];
  currentPhotos: PhotoEvidence[];
}): Promise<string[]> {
  const emailKey = normalizeEmail(params.email);
  const colPath = `userReports/${emailKey}/months/${params.period}/photos`;
  const prevSet = new Set(params.previousIds);
  const currSet = new Set(params.currentPhotos.map((p) => p.id));

  try {
    const ops: Promise<unknown>[] = [];

    for (const ph of params.currentPhotos) {
      if (!prevSet.has(ph.id)) {
        const ref = doc(
          db,
          'userReports',
          emailKey,
          'months',
          params.period,
          'photos',
          ph.id
        );
        ops.push(
          setDoc(ref, {
            id: ph.id.slice(0, 80),
            ownerEmail: emailKey,
            period: params.period,
            valueKey: params.valueKey,
            activityId: ph.activityId.slice(0, 80),
            fileName: clampStr(ph.fileName || 'foto.jpg', 180),
            dataUrl: ph.dataUrl,
            width: Math.max(1, Math.min(4000, Math.round(ph.width || 1))),
            height: Math.max(1, Math.min(4000, Math.round(ph.height || 1))),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const oldId of params.previousIds) {
      if (!currSet.has(oldId)) {
        const ref = doc(
          db,
          'userReports',
          emailKey,
          'months',
          params.period,
          'photos',
          oldId
        );
        ops.push(deleteDoc(ref));
      }
    }

    if (ops.length > 0) {
      await Promise.all(ops);
    }
    return params.currentPhotos.map((p) => p.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, colPath);
  }
}
