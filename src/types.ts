import type { PermitDefinition } from './data/permits';

export interface ApplicantProfile {
  applicantMode: 'citizen' | 'student' | 'business';
  state: string;
  businessType: string;
  premisesType: 'owned' | 'rented' | 'home_office';
  annualTurnoverLakhs: number;
  employeeCount: number;
  annualFamilyIncomeLakhs: number;
  educationLevel: 'school' | 'ug_pg' | 'professional';
  busPassCategory: 'student' | 'general' | 'senior_citizen';
  complaintCategory: 'public_service' | 'consumer' | 'municipal' | 'cyber';
}

export interface DocumentVerificationResult {
  docCategory: string;
  documentType: string;
  verificationStatus: 'verified' | 'needs_review' | 'invalid';
  confidenceLabel: 'High' | 'Medium' | 'Low';
  issuingAuthority: string;
  maskedIdentifier: string;
  holderName: string;
  validitySummary: string;
  findings: string[];
  piiRedacted: boolean;
}

export interface EligibilityEvaluationResult {
  permit: PermitDefinition;
  eligibilityStatus: 'eligible' | 'partial' | 'ineligible';
  verifiedCriteria: string[];
  missingRequirements: string[];
  matchedMandatoryCount: number;
  totalMandatoryCount: number;
}

export interface SecuredDocRecord {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  encryptionAlgorithm: 'AES-256-GCM';
  encryptionKeyId: string;
  ivHex: string;
  docCategory?: string;
  documentType: string;
  verificationStatus: 'verified' | 'needs_review' | 'invalid';
  confidenceLabel: 'High' | 'Medium' | 'Low';
  issuingAuthority: string;
  maskedIdentifier: string;
  holderName: string;
  validitySummary: string;
  findings: string[];
  piiRedacted: boolean;
  targetPermitId: string;
  createdAtIso: string;
}

export interface SavedAssessmentRecord {
  id: string;
  ownerId: string;
  permitId: string;
  permitName: string;
  jurisdiction: string;
  businessType: string;
  eligibilityStatus: 'eligible' | 'partial' | 'ineligible';
  verifiedCriteria: string[];
  missingRequirements: string[];
  requiredDocuments: string[];
  matchedDocumentIds: string[];
  nextSteps: string[];
  officialPortalUrl: string;
  createdAtIso: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  suggestedPermitIds?: string[];
  eligibilitySummary?: string;
  timestampIso: string;
}
