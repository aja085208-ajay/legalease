import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Upload,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileSearch,
  Download,
  ExternalLink,
  Trash2,
  MessageSquare,
  Search,
  FileText,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  PERMIT_KNOWLEDGE_BASE,
  evaluateEligibilityRules,
  findPermitById,
} from '../data/permits';
import {
  computeFileSha256,
  fileToBase64,
  redactPiiText,
  sealDocumentWithAesGcm,
  type SealedEnvelope,
} from '../utils/docSecurity';
import {
  deleteSecuredDocument,
  saveEligibilityAssessment,
  saveSecuredDocument,
} from '../services/vaultService';
import type {
  ApplicantProfile,
  DocumentVerificationResult,
  EligibilityEvaluationResult,
  SavedAssessmentRecord,
  SecuredDocRecord,
} from '../types';

interface DocumentVaultInterfaceProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  profile: ApplicantProfile;
  onUpdateProfile: (next: ApplicantProfile) => void;
  activePermitId: string;
  onSelectPermit: (permitId: string) => void;
  securedDocs: SecuredDocRecord[];
  onDocsChange: React.Dispatch<React.SetStateAction<SecuredDocRecord[]>>;
  assessments: SavedAssessmentRecord[];
  onAssessmentsChange: React.Dispatch<React.SetStateAction<SavedAssessmentRecord[]>>;
  onAskChatbot: (prompt: string) => void;
}

interface ActiveVerificationSession {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  envelope: SealedEnvelope;
  verification: DocumentVerificationResult;
  eligibility: EligibilityEvaluationResult;
}

const CITIZEN_SERVICE_IDS = new Set([
  'karnataka-ssp-scholarship',
  'bmtc-ksrtc-bus-pass',
  'aadhaar-enrolment-creation',
  'pan-card-creation',
  'citizen-complaint-registration',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StatusIndicator({ status }: { status: 'verified' | 'needs_review' | 'invalid' }) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (status === 'needs_review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
        Needs Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
      <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      Invalid
    </span>
  );
}

function EligibilityVerdictLabel({ status }: { status: 'eligible' | 'partial' | 'ineligible' }) {
  if (status === 'eligible') {
    return (
      <div className="flex items-center gap-2 text-emerald-800">
        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span className="text-sm font-semibold">Eligible — Mandatory Requirements Satisfied</span>
      </div>
    );
  }
  if (status === 'ineligible') {
    return (
      <div className="flex items-center gap-2 text-red-800">
        <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span className="text-sm font-semibold">Ineligible — Core Criteria or Jurisdiction Mismatch</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-amber-800">
      <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span className="text-sm font-semibold">Partially Eligible — Additional Documents Required</span>
    </div>
  );
}

function inferDocCategories(d: SecuredDocRecord): string[] {
  const list = [d.documentType];
  if (d.docCategory) list.push(d.docCategory);
  const lower = d.documentType.toLowerCase();
  if (lower.includes('aadhaar') || lower.includes('passport') || lower.includes('voter')) {
    list.push('identity_proof', 'dob_proof');
  }
  if (lower.includes('pan')) {
    list.push('pan_card', 'identity_proof');
  }
  if (
    lower.includes('lease') ||
    lower.includes('rental') ||
    lower.includes('electricity') ||
    lower.includes('deed')
  ) {
    list.push('premises_proof');
  }
  if (lower.includes('tax') || lower.includes('khata')) {
    list.push('property_tax_receipt');
  }
  if (lower.includes('noc')) {
    list.push('owner_noc');
  }
  if (lower.includes('incorporation') || lower.includes('gst') || lower.includes('partnership')) {
    list.push('incorporation_proof');
  }
  if (lower.includes('bank') || lower.includes('cheque') || lower.includes('passbook')) {
    list.push('bank_proof');
  }
  if (lower.includes('income') || lower.includes('caste') || lower.includes('nadakacheri')) {
    list.push('income_caste_cert');
  }
  if (lower.includes('bonafide') || lower.includes('student') || lower.includes('fee receipt')) {
    list.push('bonafide_cert');
  }
  if (lower.includes('marks') || lower.includes('sslc') || lower.includes('puc')) {
    list.push('marks_card', 'dob_proof');
  }
  if (lower.includes('birth')) {
    list.push('dob_proof');
  }
  if (
    lower.includes('invoice') ||
    lower.includes('complaint') ||
    lower.includes('grievance') ||
    lower.includes('receipt') ||
    lower.includes('evidence')
  ) {
    list.push('complaint_evidence');
  }
  return list;
}

export function DocumentVaultInterface({
  user,
  onSignIn,
  profile,
  onUpdateProfile,
  activePermitId,
  onSelectPermit,
  securedDocs,
  onDocsChange,
  assessments,
  onAssessmentsChange,
  onAskChatbot,
}: DocumentVaultInterfaceProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveVerificationSession | null>(null);
  const [tamperCheckResult, setTamperCheckResult] = useState<{
    fileName: string;
    sha256: string;
    matchedDoc?: SecuredDocRecord;
    checkedAt: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerTab, setLedgerTab] = useState<'documents' | 'assessments'>('documents');
  const [isDragging, setIsDragging] = useState(false);

  const selectedPermit = useMemo(
    () => findPermitById(activePermitId) || PERMIT_KNOWLEDGE_BASE[0],
    [activePermitId]
  );

  const citizenServices = useMemo(
    () => PERMIT_KNOWLEDGE_BASE.filter((p) => CITIZEN_SERVICE_IDS.has(p.id)),
    []
  );
  const businessPermits = useMemo(
    () => PERMIT_KNOWLEDGE_BASE.filter((p) => !CITIZEN_SERVICE_IDS.has(p.id)),
    []
  );

  const liveEligibility = useMemo(() => {
    if (activeSession && activeSession.eligibility.permit.id === selectedPermit.id) {
      return activeSession.eligibility;
    }
    const verifiedTypes = securedDocs
      .filter((d) => d.verificationStatus !== 'invalid')
      .flatMap(inferDocCategories);

    return evaluateEligibilityRules({
      permitId: selectedPermit.id,
      state: profile.state,
      businessType: profile.businessType,
      premisesType: profile.premisesType,
      annualTurnoverLakhs: profile.annualTurnoverLakhs,
      employeeCount: profile.employeeCount,
      annualFamilyIncomeLakhs: profile.annualFamilyIncomeLakhs,
      busPassCategory: profile.busPassCategory,
      complaintCategory: profile.complaintCategory,
      verifiedDocTypes: verifiedTypes,
    });
  }, [activeSession, selectedPermit.id, securedDocs, profile]);

  async function processUploadedFile(file: File) {
    setErrorMsg(null);
    setTamperCheckResult(null);

    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg('File exceeds the 12 MB limit. Please upload a smaller compliance document.');
      return;
    }

    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'];
    if (!allowed.includes(file.type)) {
      setErrorMsg('Unsupported file format. Please upload PNG, JPG, WEBP, PDF, or TXT.');
      return;
    }

    setIsProcessing(true);

    try {
      setPipelineStage('Computing SHA-256 fingerprint and sealing with AES-256-GCM…');
      const envelope = await sealDocumentWithAesGcm(file);

      setPipelineStage('Preparing encrypted verification request with PII redaction…');
      let textContent = '';
      let base64Data = '';
      if (file.type === 'text/plain') {
        textContent = redactPiiText(await file.text());
      } else {
        base64Data = await fileToBase64(file);
      }

      const existingVerifiedTypes = securedDocs
        .filter((d) => d.verificationStatus !== 'invalid')
        .flatMap(inferDocCategories);

      setPipelineStage('Running AI document inspection & statutory eligibility check…');
      const response = await fetch('/api/verify-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data: base64Data || undefined,
          textContent: textContent || undefined,
          sha256Hash: envelope.sha256Hash,
          targetPermitId: selectedPermit.id,
          applicantContext: profile,
          existingVerifiedDocTypes: existingVerifiedTypes,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : 'Document verification service is temporarily busy. Please try again.'
        );
      }

      const verification: DocumentVerificationResult = data.verification;
      const eligibility: EligibilityEvaluationResult = data.eligibility;

      setActiveSession({
        fileName: file.name,
        fileSizeBytes: file.size,
        mimeType: file.type,
        envelope,
        verification,
        eligibility,
      });

      if (user && user.emailVerified) {
        setPipelineStage('Saving cryptographic seal & eligibility snapshot to your Vault…');
        const savedDoc = await saveSecuredDocument(user.uid, {
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          sha256Hash: envelope.sha256Hash,
          encryptionAlgorithm: envelope.encryptionAlgorithm,
          encryptionKeyId: envelope.encryptionKeyId,
          ivHex: envelope.ivHex,
          documentType: verification.documentType,
          verificationStatus: verification.verificationStatus,
          confidenceLabel: verification.confidenceLabel,
          issuingAuthority: verification.issuingAuthority,
          maskedIdentifier: verification.maskedIdentifier,
          holderName: verification.holderName,
          validitySummary: verification.validitySummary,
          findings: verification.findings,
          piiRedacted: verification.piiRedacted,
          targetPermitId: selectedPermit.id,
        });
        savedDoc.docCategory = verification.docCategory;
        onDocsChange((prev) => [savedDoc, ...prev]);

        const savedAsmt = await saveEligibilityAssessment(user.uid, {
          permitId: eligibility.permit.id,
          permitName: eligibility.permit.name,
          jurisdiction: profile.state,
          businessType: profile.businessType,
          eligibilityStatus: eligibility.eligibilityStatus,
          verifiedCriteria: eligibility.verifiedCriteria,
          missingRequirements: eligibility.missingRequirements,
          requiredDocuments: eligibility.permit.requiredDocuments.map((d) => d.label),
          matchedDocumentIds: [savedDoc.id],
          nextSteps: eligibility.permit.applicationSteps,
          officialPortalUrl: eligibility.permit.officialPortalUrl,
        });
        onAssessmentsChange((prev) => [savedAsmt, ...prev]);
      } else {
        const localDoc: SecuredDocRecord = {
          id: `session_${Date.now()}`,
          ownerId: 'local_session',
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
          sha256Hash: envelope.sha256Hash,
          encryptionAlgorithm: envelope.encryptionAlgorithm,
          encryptionKeyId: envelope.encryptionKeyId,
          ivHex: envelope.ivHex,
          docCategory: verification.docCategory,
          documentType: verification.documentType,
          verificationStatus: verification.verificationStatus,
          confidenceLabel: verification.confidenceLabel,
          issuingAuthority: verification.issuingAuthority,
          maskedIdentifier: verification.maskedIdentifier,
          holderName: verification.holderName,
          validitySummary: verification.validitySummary,
          findings: verification.findings,
          piiRedacted: verification.piiRedacted,
          targetPermitId: selectedPermit.id,
          createdAtIso: new Date().toISOString(),
        };
        onDocsChange((prev) => [localDoc, ...prev]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process document.');
    } finally {
      setIsProcessing(false);
      setPipelineStage('');
    }
  }

  async function handleRunSampleDocument() {
    let fileName = 'bengaluru_commercial_lease_sample.txt';
    let sampleText = `COMMERCIAL LEASE & RENT AGREEMENT (KARNATAKA)
Executed at Bengaluru, Karnataka on 12-01-2026
Lessor: Sri Raghavendra Estates Pvt Ltd, Indiranagar, Bengaluru 560038
Lessee: Ananya Sharma (Proprietor - Brew & Bean Café), PAN: ABCDE1234F
Premises: Shop No. 4, Ground Floor, 100 Feet Road, Indiranagar, Bengaluru
Property Tax Khata ID: BBMP-KHT-884219 (FY 2025-26 Property Tax Paid Receipt Attached)
Permitted Use: Commercial Café & Bakery Establishment
Signed by Lessor, Lessee & Two Witnesses with e-Stamp Paper Certificate No. IN-KA9928371625.`;

    if (selectedPermit.id === 'karnataka-ssp-scholarship') {
      fileName = 'karnataka_income_caste_certificate_sample.txt';
      sampleText = `GOVERNMENT OF KARNATAKA — NADAKACHERI REVENUE DEPARTMENT
CASTE & INCOME CERTIFICATE (FOR EDUCATIONAL SCHOLARSHIP PURPOSES)
RD Certificate Number: RD0038291048215
Applicant Name: Karthik Gowda R | S/O Ramesh Gowda
Address: Mallathahalli, Bengaluru Urban, Karnataka 560056
Annual Family Income: INR 1,85,000 (Rupees One Lakh Eighty Five Thousand Only)
Validity: Valid for 5 Years from Issue Date (Issued 10-08-2025)
Digitally Signed by Tahsildar, Bengaluru North Taluk.`;
    } else if (selectedPermit.id === 'bmtc-ksrtc-bus-pass') {
      fileName = 'student_bonafide_certificate_sample.txt';
      sampleText = `INSTITUTION BONAFIDE & STUDY CERTIFICATE (BMTC / KSRTC BUS PASS)
Dr. Ambedkar Institute of Technology, Bengaluru - 560056
Academic Year: 2025-2026 | USN: 1DA24IS011
Student Name: Aryanand Kumar | Course: B.E. Information Science & Engineering (2nd Year)
Tuition Fee Receipt No: AIT-2025-9942 (Paid)
Residential Address: Nagarabhavi, Bengaluru 560072
Certified by Principal / Registrar with Institutional Seal.`;
    } else if (
      selectedPermit.id === 'aadhaar-enrolment-creation' ||
      selectedPermit.id === 'pan-card-creation'
    ) {
      fileName = 'sslc_dob_identity_sample.txt';
      sampleText = `KARNATAKA SCHOOL EXAMINATION AND ASSESSMENT BOARD — SSLC MARKS CARD
Candidate Name: Priya Nair | Date of Birth: 14-05-2004
Registration No: 20200481922 | District: Bengaluru South, Karnataka
Valid Proof of Date of Birth & Identity Record for UIDAI Aadhaar / PAN Form 49A Verification.`;
    } else if (selectedPermit.id === 'citizen-complaint-registration') {
      fileName = 'consumer_complaint_invoice_sample.txt';
      sampleText = `TAX INVOICE & PAYMENT RECEIPT — SUPPORTING GRIEVANCE EVIDENCE
Merchant: MetroTech Electronics Pvt Ltd, Bengaluru
Order ID: ORD-KA-2026-44182 | Invoice Date: 18-11-2026
Amount Paid: INR 18,499 via UPI Reference 632188492011
Issue Summary: Defective appliance delivered; replacement denied after 14-day escalation window.`;
    }

    const sampleFile = new File([sampleText], fileName, { type: 'text/plain' });
    await processUploadedFile(sampleFile);
  }

  async function handleTamperVerifyFile(file: File) {
    setErrorMsg(null);
    const sha256 = await computeFileSha256(file);
    const matched = securedDocs.find((d) => d.sha256Hash === sha256);
    setTamperCheckResult({
      fileName: file.name,
      sha256,
      matchedDoc: matched,
      checkedAt: new Date().toISOString(),
    });
  }

  function handleDownloadEncryptedEnvelope() {
    if (!activeSession) return;
    const exportObj = {
      schema: 'legalease-encrypted-envelope-v1',
      fileName: activeSession.fileName,
      mimeType: activeSession.mimeType,
      sha256Hash: activeSession.envelope.sha256Hash,
      encryptionAlgorithm: activeSession.envelope.encryptionAlgorithm,
      encryptionKeyId: activeSession.envelope.encryptionKeyId,
      ivHex: activeSession.envelope.ivHex,
      sealedAtIso: activeSession.envelope.sealedAtIso,
      verificationSummary: activeSession.verification,
      encryptedPayloadBase64: activeSession.envelope.encryptedBlobBase64,
      keyJwk: activeSession.envelope.keyExportJwk,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSession.fileName}.legalease.enc.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteDoc(docId: string) {
    if (user && user.emailVerified && !docId.startsWith('session_')) {
      await deleteSecuredDocument(user.uid, docId);
    }
    onDocsChange((prev) => prev.filter((d) => d.id !== docId));
  }

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return securedDocs;
    return securedDocs.filter(
      (d) =>
        d.fileName.toLowerCase().includes(q) ||
        d.documentType.toLowerCase().includes(q) ||
        d.sha256Hash.toLowerCase().includes(q) ||
        d.issuingAuthority.toLowerCase().includes(q)
    );
  }, [securedDocs, searchQuery]);

  const sampleButtonLabel =
    selectedPermit.id === 'karnataka-ssp-scholarship'
      ? 'Test Sample Income/Caste Cert'
      : selectedPermit.id === 'bmtc-ksrtc-bus-pass'
        ? 'Test Sample Student Bonafide'
        : selectedPermit.id === 'aadhaar-enrolment-creation' ||
            selectedPermit.id === 'pan-card-creation'
          ? 'Test Sample SSLC DoB Record'
          : selectedPermit.id === 'citizen-complaint-registration'
            ? 'Test Sample Dispute Receipt'
            : 'Test Sample Bengaluru Lease';

  return (
    <div className="space-y-6">
      {/* Applicant & Target Service/Permit Configuration Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Service Selection &amp; Eligibility Parameters
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Choose a Scholarship, Bus Pass, Aadhaar/PAN, Complaint Registration, or Business Permit, then upload documents to seal, verify, and check eligibility.
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Sign in with Google to Persist Vault
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2">
            <label htmlFor="vault-permit" className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Service or Legal Permit
            </label>
            <select
              id="vault-permit"
              value={selectedPermit.id}
              onChange={(e) => onSelectPermit(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            >
              <optgroup label="Citizen, Student & Identity Services">
                {citizenServices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Business & Legal Permits (Karnataka / India)">
                {businessPermits.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label htmlFor="vault-state" className="block text-xs font-medium text-slate-700 mb-1.5">
              State / City
            </label>
            <input
              id="vault-state"
              type="text"
              value={profile.state}
              onChange={(e) => onUpdateProfile({ ...profile, state: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          {selectedPermit.id === 'karnataka-ssp-scholarship' ? (
            <>
              <div>
                <label
                  htmlFor="vault-income"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Family Income (₹ Lakhs)
                </label>
                <input
                  id="vault-income"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={profile.annualFamilyIncomeLakhs}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      annualFamilyIncomeLakhs: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="vault-edu" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Education Level
                </label>
                <select
                  id="vault-edu"
                  value={profile.educationLevel}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      educationLevel: e.target.value as ApplicantProfile['educationLevel'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                >
                  <option value="school">Pre-Matric / School / PU</option>
                  <option value="ug_pg">UG / PG Degree</option>
                  <option value="professional">Engineering / Medical / Prof.</option>
                </select>
              </div>
            </>
          ) : selectedPermit.id === 'bmtc-ksrtc-bus-pass' ? (
            <>
              <div className="sm:col-span-2">
                <label
                  htmlFor="vault-buspass"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Bus Pass Category
                </label>
                <select
                  id="vault-buspass"
                  value={profile.busPassCategory}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      busPassCategory: e.target.value as ApplicantProfile['busPassCategory'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                >
                  <option value="student">Student Concessional Pass (BMTC / KSRTC)</option>
                  <option value="general">General Monthly / Annual Commuter Pass</option>
                  <option value="senior_citizen">Senior Citizen Concession (60+ Years)</option>
                </select>
              </div>
            </>
          ) : selectedPermit.id === 'citizen-complaint-registration' ? (
            <>
              <div className="sm:col-span-2">
                <label
                  htmlFor="vault-complaint"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Complaint Category
                </label>
                <select
                  id="vault-complaint"
                  value={profile.complaintCategory}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      complaintCategory: e.target.value as ApplicantProfile['complaintCategory'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                >
                  <option value="public_service">Public Service Delay (IPGRS / CPGRAMS)</option>
                  <option value="consumer">Consumer / E-Commerce Dispute</option>
                  <option value="municipal">Municipal / Civic Issue (BBMP Sahaya)</option>
                  <option value="cyber">Cyber Fraud / Online Incident (1930)</option>
                </select>
              </div>
            </>
          ) : selectedPermit.id === 'aadhaar-enrolment-creation' ||
            selectedPermit.id === 'pan-card-creation' ? (
            <>
              <div className="sm:col-span-2">
                <label
                  htmlFor="vault-purpose"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Applicant Purpose
                </label>
                <input
                  id="vault-purpose"
                  type="text"
                  value={profile.businessType}
                  onChange={(e) => onUpdateProfile({ ...profile, businessType: e.target.value })}
                  placeholder="e.g., New Card Creation / Address Update"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="vault-premises"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Premises Occupancy
                </label>
                <select
                  id="vault-premises"
                  value={profile.premisesType}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      premisesType: e.target.value as ApplicantProfile['premisesType'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                >
                  <option value="rented">Rented Commercial</option>
                  <option value="owned">Owned Commercial</option>
                  <option value="home_office">Home Office / Residential</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="vault-turnover"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Turnover (₹L)
                  </label>
                  <input
                    id="vault-turnover"
                    type="number"
                    min={0}
                    max={100000}
                    value={profile.annualTurnoverLakhs}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        annualTurnoverLakhs: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="vault-staff"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Employees
                  </label>
                  <input
                    id="vault-staff"
                    type="number"
                    min={0}
                    max={10000}
                    value={profile.employeeCount}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        employeeCount: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Main 2-Column Verification & Eligibility Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Upload, Encrypt & Tamper Verification */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                1. Secure Document Upload &amp; Sealing
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Documents are hashed (SHA-256), sealed locally with AES-256-GCM, and PII-masked before verification.
              </p>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processUploadedFile(dropped);
              }}
              className={`block border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/70'
              }`}
            >
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                disabled={isProcessing}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) void processUploadedFile(chosen);
                  e.target.value = '';
                }}
                className="sr-only"
              />
              <Upload className="w-7 h-7 text-blue-700 mx-auto" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {isProcessing ? 'Securing & Verifying Document…' : 'Drop compliance document or browse'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                PDF, PNG, JPG, WEBP, or TXT up to 12 MB
              </p>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleRunSampleDocument()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                {sampleButtonLabel}
              </button>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors whitespace-nowrap shrink-0">
                <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Verify File Integrity</span>
                <input
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleTamperVerifyFile(f);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {isProcessing && pipelineStage && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-xs font-medium text-blue-900">
                {pipelineStage}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
              >
                {errorMsg}
              </div>
            )}

            {tamperCheckResult && (
              <div
                className={`p-4 border rounded-lg text-xs space-y-1.5 ${
                  tamperCheckResult.matchedDoc
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  {tamperCheckResult.matchedDoc ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Integrity Verified — Zero Tampering Detected
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      No Matching Seal Found in Vault
                    </>
                  )}
                </div>
                <p className="font-mono break-all text-[11px] opacity-90">
                  SHA-256: {tamperCheckResult.sha256}
                </p>
                {tamperCheckResult.matchedDoc && (
                  <p>
                    Matches vaulted record <strong>{tamperCheckResult.matchedDoc.fileName}</strong> (
                    {tamperCheckResult.matchedDoc.documentType}).
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-slate-200 space-y-2.5 text-xs text-slate-600">
            <h4 className="font-semibold text-slate-900">Document Security Controls</h4>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Client-Side AES-256-GCM &amp; SHA-256:</strong> Files are encrypted and fingerprinted in your browser via Web Crypto.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>PII Minimization:</strong> Aadhaar, PAN, and bank digits are masked before storing verification records.
              </span>
            </div>
          </div>
        </section>

        {/* Right: Verification Result & Eligibility Criteria Assessment */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {activeSession ? (
            <div className="pb-6 border-b border-slate-200 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Latest Document Check</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatBytes(activeSession.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Confidence: {activeSession.verification.confidenceLabel}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    {activeSession.verification.documentType}
                  </h3>
                </div>
                <StatusIndicator status={activeSession.verification.verificationStatus} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500 block">Issuing Authority</span>
                  <span className="font-medium text-slate-900">
                    {activeSession.verification.issuingAuthority}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Masked Identifier (PII Redacted)</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {activeSession.verification.maskedIdentifier}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Encryption Seal</span>
                  <span className="font-mono text-slate-800">
                    {activeSession.envelope.encryptionAlgorithm} · {activeSession.envelope.encryptionKeyId}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Validity Status</span>
                  <span className="font-medium text-slate-900">
                    {activeSession.verification.validitySummary}
                  </span>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                  <span className="text-slate-500 block">SHA-256 Integrity Digest</span>
                  <span className="font-mono text-[11px] text-slate-800 break-all tabular-nums">
                    {activeSession.envelope.sha256Hash}
                  </span>
                </div>
              </div>

              {activeSession.verification.findings.length > 0 && (
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {activeSession.verification.findings.map((finding, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" aria-hidden="true" />
                      <span>{finding}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadEncryptedEnvelope}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download Encrypted Envelope (.json)
                </button>
              </div>
            </div>
          ) : (
            <div className="pb-5 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                2. Eligibility Criteria &amp; Required Checklist
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Upload a document on the left to inspect its cryptographic seal and match it against{' '}
                <strong>{selectedPermit.shortName}</strong> requirements.
              </p>
            </div>
          )}

          {/* Eligibility Criteria Assessment */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <EligibilityVerdictLabel status={liveEligibility.eligibilityStatus} />
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {liveEligibility.matchedMandatoryCount}/{liveEligibility.totalMandatoryCount} mandatory docs verified
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-900">
                  Verified Criteria &amp; Documents
                </h4>
                {liveEligibility.verifiedCriteria.length === 0 ? (
                  <p className="text-xs text-slate-500">No criteria verified yet.</p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700">
                    {liveEligibility.verifiedCriteria.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-900">
                  What Is Still Required
                </h4>
                {liveEligibility.missingRequirements.length === 0 ? (
                  <p className="text-xs text-emerald-800">
                    All mandatory documents and eligibility conditions are satisfied for filing.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700">
                    {liveEligibility.missingRequirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900">
                  Official Application Procedure ({selectedPermit.shortName})
                </h4>
                <span className="text-xs text-slate-500 tabular-nums">
                  Fee: {selectedPermit.feeEstimate} · Verified {selectedPermit.lastVerified}
                </span>
              </div>

              <ol className="space-y-1.5 text-xs text-slate-700">
                {selectedPermit.applicationSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-slate-500 tabular-nums shrink-0">{idx + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href={selectedPermit.officialPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open {selectedPermit.officialPortalName}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const missingSummary =
                      liveEligibility.missingRequirements.length > 0
                        ? liveEligibility.missingRequirements.join('; ')
                        : 'All mandatory documents verified.';
                    if (selectedPermit.id === 'citizen-complaint-registration') {
                      onAskChatbot(
                        `Help me draft a formal complaint for ${profile.complaintCategory.replace('_', ' ')} in ${profile.state}. My current status is "${liveEligibility.eligibilityStatus}". Missing or remaining items: ${missingSummary}. Provide the exact portal steps and a ready-to-submit complaint template.`
                      );
                    } else {
                      onAskChatbot(
                        `I am checking eligibility for ${selectedPermit.name} in ${profile.state}. My current status is "${liveEligibility.eligibilityStatus}". Missing or remaining items: ${missingSummary}. Explain how to complete these requirements.`
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  {selectedPermit.id === 'citizen-complaint-registration'
                    ? 'Draft Formal Complaint with AI'
                    : 'Consult AI Assistant on Gaps'}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Vault Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setLedgerTab('documents')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                ledgerTab === 'documents'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Secured Documents ({securedDocs.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('assessments')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                ledgerTab === 'assessments'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Eligibility Assessments ({assessments.length})
            </button>
          </div>

          {ledgerTab === 'documents' && (
            <div className="relative w-full sm:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by file, type, or SHA-256…"
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>
          )}
        </div>

        {ledgerTab === 'documents' ? (
          filteredDocs.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm font-medium text-slate-700">No secured documents in vault yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload a compliance or citizen service document above to generate its SHA-256 fingerprint, AES-256-GCM seal, and verification report.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Document</th>
                    <th className="py-2.5 px-4">Masked ID &amp; Authority</th>
                    <th className="py-2.5 px-4">SHA-256 Fingerprint</th>
                    <th className="py-2.5 px-4">Security Seal</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{doc.documentType}</div>
                        <div className="text-slate-500 truncate max-w-[220px]">{doc.fileName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800 tabular-nums">
                          {doc.maskedIdentifier}
                        </div>
                        <div className="text-slate-500 truncate max-w-[200px]">
                          {doc.issuingAuthority}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 tabular-nums">
                        {doc.sha256Hash.slice(0, 16)}…{doc.sha256Hash.slice(-8)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800">{doc.encryptionAlgorithm}</div>
                        <div className="text-slate-500 font-mono text-[11px]">{doc.encryptionKeyId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusIndicator status={doc.verificationStatus} />
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(doc.id)}
                          aria-label={`Remove ${doc.fileName}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : assessments.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
            <p className="text-sm font-medium text-slate-700">No saved eligibility assessments yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Sign in with Google and verify a document to record timestamped eligibility evaluations in Firestore.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {assessments.map((a) => (
              <div key={a.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{a.jurisdiction}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.businessType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{new Date(a.createdAtIso).toLocaleDateString()}</span>
                  </div>
                  <h4 className="mt-1 text-sm font-semibold text-slate-900">{a.permitName}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {a.verifiedCriteria.length} criteria met · {a.missingRequirements.length} items required
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-medium ${
                      a.eligibilityStatus === 'eligible'
                        ? 'text-emerald-700'
                        : a.eligibilityStatus === 'ineligible'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {a.eligibilityStatus === 'eligible'
                      ? 'Eligible'
                      : a.eligibilityStatus === 'ineligible'
                        ? 'Ineligible'
                        : 'Action Required'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPermit(a.permitId)}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Load Service
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
