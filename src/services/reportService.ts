import { collection, doc, getDoc, getDocFromServer, onSnapshot, query, setDoc, updateDoc, writeBatch, type Unsubscribe } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import type { Report, ReportStatus } from '../types';

const reportsCol = collection(firestore, 'reports');
const adminUsersCol = collection(firestore, 'adminUsers');

export class ReportError extends Error {}

export function getReportId(reporterId: string, reportedUserId: string): string {
  return `${reporterId}_${reportedUserId}`;
}

export async function submitReport(
  reporterId: string,
  reportedUserId: string,
  reason: string
): Promise<void> {
  try {
    await setDoc(doc(reportsCol, getReportId(reporterId, reportedUserId)), {
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      reason,
      status: 'pending' as ReportStatus,
      submitted_at: Date.now(),
    });
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      throw new ReportError('You may only submit one report for the same student.');
    }
    throw error;
  }
}

/** Checks the signed-in user's own admin marker. Other users' role records are never readable. */
export async function isAdmin(uid: string, source: 'default' | 'server' = 'default'): Promise<boolean> {
  const role = doc(adminUsersCol, uid);
  const snapshot = await (source === 'server' ? getDocFromServer(role) : getDoc(role));
  return snapshot.exists();
}

export function subscribeToReports(
  callback: (reports: Report[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(reportsCol),
    (snapshot) => {
      callback(
        snapshot.docs
          .map((item) => ({ report_id: item.id, ...item.data() } as Report))
          .sort((first, second) => second.submitted_at - first.submitted_at)
      );
    },
    onError
  );
}

export async function resolveReport(reportId: string, adminUid: string): Promise<void> {
  await updateDoc(doc(reportsCol, reportId), {
    status: 'resolved' as ReportStatus,
    resolved_at: Date.now(),
    resolved_by: adminUid,
  });
}

export async function suspendReportedAccount(report: Report, adminUid: string): Promise<void> {
  const userId = report.reported_user_id;
  if (adminUid === userId) throw new Error('You cannot suspend your own administrator account.');
  const now = Date.now();
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'accountSuspensions', userId), {
    user_id: userId,
    reason: report.reason.trim() || 'Account suspended after a moderation review.',
    suspended_at: now,
    suspended_by: adminUid,
  });
  batch.update(doc(reportsCol, report.report_id), {
    status: 'resolved' as ReportStatus,
    resolved_at: now,
    resolved_by: adminUid,
  });
  await batch.commit();
}
