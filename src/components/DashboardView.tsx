import React, { useMemo, useState } from 'react';
import {
  MessageSquare,
  ShieldCheck,
  ArrowRight,
  ExternalLink,
  FileCheck2,
  Lock,
  CheckCircle2,
  GraduationCap,
  Bus,
  CreditCard,
  AlertCircle,
  Briefcase,
} from 'lucide-react';
import { PERMIT_KNOWLEDGE_BASE } from '../data/permits';
import type {
  ApplicantProfile,
  SavedAssessmentRecord,
  SecuredDocRecord,
} from '../types';

interface DashboardViewProps {
  profile: ApplicantProfile;
  securedDocs: SecuredDocRecord[];
  assessments: SavedAssessmentRecord[];
  onEnterChatbot: (prompt?: string, permitId?: string) => void;
  onEnterVault: (permitId?: string) => void;
}

type CategoryFilter =
  | 'all'
  | 'Scholarships'
  | 'Bus Pass'
  | 'Aadhaar & PAN'
  | 'Complaint Registration'
  | 'business';

const HIGHLIGHT_MODULES = [
  {
    id: 'karnataka-ssp-scholarship',
    category: 'Scholarships' as const,
    title: 'Scholarship Eligibility (SSP & NSP)',
    summary: 'Post-Matric, Pre-Matric & Vidyasiri schemes, income limits, and RD certificate checks.',
    icon: GraduationCap,
  },
  {
    id: 'bmtc-ksrtc-bus-pass',
    category: 'Bus Pass' as const,
    title: 'Bus Pass Application (BMTC / KSRTC)',
    summary: 'Student concessional, commuter, and senior citizen bus passes via Seva Sindhu.',
    icon: Bus,
  },
  {
    id: 'aadhaar-enrolment-creation',
    category: 'Aadhaar & PAN' as const,
    title: 'Aadhaar & PAN Card Creation',
    summary: 'New Aadhaar Seva Kendra enrolment, Instant e-PAN, and Form 49A document checks.',
    icon: CreditCard,
  },
  {
    id: 'citizen-complaint-registration',
    category: 'Complaint Registration' as const,
    title: 'Complaint Registration',
    summary: 'Karnataka IPGRS, CPGRAMS, Consumer Helpline, and Cyber Crime filing & AI drafting.',
    icon: AlertCircle,
  },
  {
    id: 'bbmp-trade-license',
    category: 'business' as const,
    title: 'Business & Legal Permits',
    summary: 'BBMP Trade License, Shops & Establishments, FSSAI, GST, Udyam, KSPCB, and Fire NOC.',
    icon: Briefcase,
  },
];

export function DashboardView({
  profile,
  securedDocs,
  assessments,
  onEnterChatbot,
  onEnterVault,
}: DashboardViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const verifiedDocCount = useMemo(
    () => securedDocs.filter((d) => d.verificationStatus === 'verified').length,
    [securedDocs]
  );

  const filteredDirectory = useMemo(() => {
    if (categoryFilter === 'all') return PERMIT_KNOWLEDGE_BASE;
    if (categoryFilter === 'business') {
      return PERMIT_KNOWLEDGE_BASE.filter(
        (p) =>
          p.category !== 'Scholarships' &&
          p.category !== 'Bus Pass' &&
          p.category !== 'Aadhaar & PAN' &&
          p.category !== 'Complaint Registration'
      );
    }
    return PERMIT_KNOWLEDGE_BASE.filter((p) => p.category === categoryFilter);
  }, [categoryFilter]);

  return (
    <div className="space-y-8">
      {/* Real Metric Overview Strip */}
      <section aria-label="Workspace Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Services &amp; Permits Indexed</span>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {PERMIT_KNOWLEDGE_BASE.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">Karnataka &amp; Pan-India</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Secured Vault Documents</span>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {securedDocs.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">SHA-256 + AES-256-GCM</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Verified Documents</span>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {verifiedDocCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">PII redacted automatically</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Eligibility Assessments</span>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {assessments.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">Saved compliance checks</p>
        </div>
      </section>

      {/* Primary Entry Cards to the Two Main Interfaces */}
      <section aria-label="Primary Interfaces" className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <article className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>01. Conversational Guidance</span>
              <span aria-hidden="true">·</span>
              <span>Natural Language &amp; Rule Engine</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Enter AI Citizen &amp; Permit Chatbot
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Ask questions in plain language about Scholarships, BMTC/KSRTC Bus Passes, Aadhaar &amp; PAN creation, Complaint Registration, or Karnataka Business Permits. Receive instant eligibility guidance, document checklists, and official portal links.
            </p>

            <div className="pt-2 space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Personalized guidance calibrated to {profile.state}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Drafts formal citizen complaints and explains missing requirements</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onEnterChatbot()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              Open AI Chatbot
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>02. Document Security &amp; Verification</span>
              <span aria-hidden="true">·</span>
              <span>AES-256-GCM + SHA-256</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Enter Document Verification &amp; Eligibility Vault
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Upload identity, income/caste, bonafide, lease, or complaint evidence documents. LegalEase seals files locally with AES-256-GCM, masks sensitive PII, verifies authenticity, and lists exactly what criteria and documents are still required.
            </p>

            <div className="pt-2 space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Client-side SHA-256 tamper verification &amp; encrypted envelope export</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Instant gap analysis across all 12 citizen &amp; permit checklists</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onEnterVault()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              Open Document Vault
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </article>
      </section>

      {/* Core Modules Quick-Launch Strip */}
      <section aria-label="Core Service Modules" className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Quick-Launch Modules</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Jump directly into any citizen service or permit category to check eligibility or chat with AI.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {HIGHLIGHT_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <Icon className="w-5 h-5 text-blue-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-900">{mod.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{mod.summary}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(mod.category)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterVault(mod.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                  >
                    Verify Docs
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Citizen Services & Legal Permit Directory */}
      <section id="permits" className="pt-6 border-t border-slate-200 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              All Citizen Services &amp; Legal Permits
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Includes Scholarships, Bus Pass, Aadhaar &amp; PAN Creation, Complaint Registration, and all Karnataka &amp; India Business Permits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 border border-slate-200 rounded-lg">
            {(
              [
                { id: 'all', label: 'All Services' },
                { id: 'Scholarships', label: 'Scholarships' },
                { id: 'Bus Pass', label: 'Bus Pass' },
                { id: 'Aadhaar & PAN', label: 'Aadhaar & PAN' },
                { id: 'Complaint Registration', label: 'Complaints' },
                { id: 'business', label: 'Business Permits' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDirectory.map((permit) => (
            <article
              key={permit.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{permit.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{permit.jurisdiction}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">{permit.name}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{permit.description}</p>

                <div className="pt-2 space-y-1.5 text-xs text-slate-600">
                  <div>
                    <span className="font-medium text-slate-800">Authority:</span>{' '}
                    {permit.issuingAuthority}
                  </div>
                  <div className="tabular-nums">
                    <span className="font-medium text-slate-800">Timeline:</span>{' '}
                    {permit.processingTimeline} · {permit.feeEstimate}
                  </div>
                  <div>
                    <span className="font-medium text-slate-800">Mandatory Docs:</span>{' '}
                    <span className="tabular-nums">
                      {permit.requiredDocuments.filter((d) => d.mandatory).length} required
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <a
                  href={permit.officialPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  Portal
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onEnterChatbot(
                        `Explain eligibility criteria, required documents, and step-by-step application procedure for ${permit.name} in ${profile.state}.`,
                        permit.id
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    Chat AI
                  </button>

                  <button
                    type="button"
                    onClick={() => onEnterVault(permit.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Verify &amp; Check
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
