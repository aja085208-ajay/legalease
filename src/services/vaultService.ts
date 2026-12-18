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
  Timestamp,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { SavedAssessmentRecord, SecuredDocRecord } from '../types';

function sanitizeId(raw: string, fallback = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length >= 2 ? cleaned : `${fallback}_${Date.now()}`;
}

function clampStr(raw: string, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = raw.trim();
  const val = trimmed.length >= minLen ? trimmed : fallback;
  return val.slice(0, maxLen);
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User, defaultState = 'Karnataka'): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || 'LegalEase User').slice(0, 120),
        email: (user.email || 'verified@user.local').slice(0, 200),
        defaultState: defaultState.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSecuredDocument(
  uid: string,
  record: Omit<SecuredDocRecord, 'id' | 'ownerId' | 'createdAtIso' | 'docCategory'>
): Promise<SecuredDocRecord> {
  const docId = sanitizeId(`sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `users/${uid}/documents/${docId}`;

  const payload = {
    ownerId: uid,
    fileName: clampStr(record.fileName, 'document', 1, 200),
    mimeType: clampStr(record.mimeType, 'application/octet-stream', 3, 100),
    fileSizeBytes: Math.max(1, Math.min(20000000, Math.round(record.fileSizeBytes || 1))),
    sha256Hash: record.sha256Hash.toLowerCase(),
    encryptionAlgorithm: 'AES-256-GCM' as const,
    encryptionKeyId: sanitizeId(record.encryptionKeyId, 'KEY').slice(0, 64),
    ivHex: record.ivHex.toLowerCase(),
    documentType: clampStr(record.documentType, 'Uploaded Document', 2, 100),
    verificationStatus: record.verificationStatus,
    confidenceLabel: record.confidenceLabel,
    issuingAuthority: clampStr(record.issuingAuthority, 'Unverified Issuer', 1, 160),
    maskedIdentifier: clampStr(record.maskedIdentifier, 'Masked', 1, 64),
    holderName: clampStr(record.holderName, 'Applicant', 1, 120),
    validitySummary: clampStr(record.validitySummary, 'Checked on upload', 1, 160),
    findings: record.findings.slice(0, 8).map((f) => clampStr(String(f), 'Verified', 1, 240)),
    piiRedacted: Boolean(record.piiRedacted),
    targetPermitId: sanitizeId(record.targetPermitId, 'permit').slice(0, 80),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'documents', docId), payload);
    return {
      ...payload,
      id: docId,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listSecuredDocuments(uid: string): Promise<SecuredDocRecord[]> {
  const path = `users/${uid}/documents`;
  try {
    const q = query(
      collection(db, 'users', uid, 'documents'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        fileName: String(data.fileName || 'Document'),
        mimeType: String(data.mimeType || 'application/octet-stream'),
        fileSizeBytes: Number(data.fileSizeBytes || 0),
        sha256Hash: String(data.sha256Hash || ''),
        encryptionAlgorithm: 'AES-256-GCM' as const,
        encryptionKeyId: String(data.encryptionKeyId || ''),
        ivHex: String(data.ivHex || ''),
        documentType: String(data.documentType || 'Uploaded Document'),
        verificationStatus:
          data.verificationStatus === 'verified' ||
          data.verificationStatus === 'needs_review' ||
          data.verificationStatus === 'invalid'
            ? data.verificationStatus
            : 'needs_review',
        confidenceLabel:
          data.confidenceLabel === 'High' ||
          data.confidenceLabel === 'Medium' ||
          data.confidenceLabel === 'Low'
            ? data.confidenceLabel
            : 'Medium',
        issuingAuthority: String(data.issuingAuthority || ''),
        maskedIdentifier: String(data.maskedIdentifier || ''),
        holderName: String(data.holderName || ''),
        validitySummary: String(data.validitySummary || ''),
        findings: Array.isArray(data.findings) ? data.findings.map(String) : [],
        piiRedacted: Boolean(data.piiRedacted),
        targetPermitId: String(data.targetPermitId || ''),
        createdAtIso: toIsoString(data.createdAt),
      };
    });
    return docs.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSecuredDocument(uid: string, docId: string): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveEligibilityAssessment(
  uid: string,
  assessment: Omit<SavedAssessmentRecord, 'id' | 'ownerId' | 'createdAtIso'>
): Promise<SavedAssessmentRecord> {
  const assessmentId = sanitizeId(`asmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `users/${uid}/assessments/${assessmentId}`;

  const payload = {
    ownerId: uid,
    permitId: sanitizeId(assessment.permitId, 'permit').slice(0, 80),
    permitName: clampStr(assessment.permitName, 'Legal Permit', 2, 160),
    jurisdiction: clampStr(assessment.jurisdiction, 'Karnataka', 2, 80),
    businessType: clampStr(assessment.businessType, 'General', 2, 100),
    eligibilityStatus: assessment.eligibilityStatus,
    verifiedCriteria: assessment.verifiedCriteria.slice(0, 15).map((s) => clampStr(String(s), 'Criterion checked', 1, 240)),
    missingRequirements: assessment.missingRequirements.slice(0, 15).map((s) => clampStr(String(s), 'Requirement noted', 1, 240)),
    requiredDocuments: assessment.requiredDocuments.slice(0, 15).map((s) => clampStr(String(s), 'Document required', 1, 240)),
    matchedDocumentIds: assessment.matchedDocumentIds.slice(0, 15).map((s) => sanitizeId(s, 'doc')),
    nextSteps: assessment.nextSteps.slice(0, 12).map((s) => clampStr(String(s), 'Proceed to portal', 1, 240)),
    officialPortalUrl: assessment.officialPortalUrl.startsWith('https://')
      ? assessment.officialPortalUrl.slice(0, 300)
      : 'https://sevasindhu.karnataka.gov.in/',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'assessments', assessmentId), payload);
    return {
      ...payload,
      id: assessmentId,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listEligibilityAssessments(uid: string): Promise<SavedAssessmentRecord[]> {
  const path = `users/${uid}/assessments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'assessments'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        permitId: String(data.permitId || ''),
        permitName: String(data.permitName || ''),
        jurisdiction: String(data.jurisdiction || ''),
        businessType: String(data.businessType || ''),
        eligibilityStatus:
          data.eligibilityStatus === 'eligible' ||
          data.eligibilityStatus === 'partial' ||
          data.eligibilityStatus === 'ineligible'
            ? data.eligibilityStatus
            : 'partial',
        verifiedCriteria: Array.isArray(data.verifiedCriteria) ? data.verifiedCriteria.map(String) : [],
        missingRequirements: Array.isArray(data.missingRequirements)
          ? data.missingRequirements.map(String)
          : [],
        requiredDocuments: Array.isArray(data.requiredDocuments)
          ? data.requiredDocuments.map(String)
          : [],
        matchedDocumentIds: Array.isArray(data.matchedDocumentIds)
          ? data.matchedDocumentIds.map(String)
          : [],
        nextSteps: Array.isArray(data.nextSteps) ? data.nextSteps.map(String) : [],
        officialPortalUrl: String(data.officialPortalUrl || 'https://sevasindhu.karnataka.gov.in/'),
        createdAtIso: toIsoString(data.createdAt),
      };
    });
    return list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
