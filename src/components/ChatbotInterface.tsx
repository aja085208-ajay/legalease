import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  ExternalLink,
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  Building2,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { PERMIT_KNOWLEDGE_BASE, findPermitById } from '../data/permits';
import type { ApplicantProfile, ChatMessage, SecuredDocRecord } from '../types';

interface ChatbotInterfaceProps {
  profile: ApplicantProfile;
  onUpdateProfile: (next: ApplicantProfile) => void;
  activePermitId: string;
  onSelectPermit: (permitId: string) => void;
  onSwitchToVault: (permitId?: string) => void;
  securedDocs: SecuredDocRecord[];
  initialPrompt?: string | null;
  onConsumeInitialPrompt: () => void;
}

const STARTER_PROMPTS = [
  {
    label: 'Scholarship Eligibility',
    prompt:
      'Am I eligible for Karnataka SSP Post-Matric or Vidyasiri scholarship with ₹2.1 lakh annual family income, and what documents are required?',
  },
  {
    label: 'Bus Pass Application',
    prompt:
      'How do I apply for a BMTC or KSRTC student bus pass through Seva Sindhu and what documents do I need to upload?',
  },
  {
    label: 'Aadhaar & PAN Creation',
    prompt:
      'What are the eligibility criteria, required documents, and steps to create a new PAN card (Instant e-PAN / Form 49A) and enrol for Aadhaar?',
  },
  {
    label: 'Complaint Registration',
    prompt:
      'How do I register an official complaint on Karnataka Janaspandana (IPGRS) or National Consumer Helpline, and can you help draft a complaint?',
  },
  {
    label: 'Business Permits (Karnataka)',
    prompt:
      'I want to open a café in Bengaluru with 6 employees in a rented shop. Which legal permits and documents do I need?',
  },
];

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineFormatting(line: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  const parts = line.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline underline-offset-2 hover:text-blue-800 inline-flex items-center gap-1"
        >
          {linkMatch[1]}
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function SafeFormattedReply({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-[15px] leading-relaxed text-slate-700">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-semibold text-slate-900 pt-1">
              {renderInlineFormatting(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base font-semibold text-slate-900 pt-1">
              {renderInlineFormatting(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
              <span>{renderInlineFormatting(line.slice(2))}</span>
            </div>
          );
        }
        const numbered = line.match(/^(\d+)\.\s+(.*)$/);
        if (numbered) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="font-mono text-xs font-medium text-slate-500 mt-1 tabular-nums shrink-0">
                {numbered[1]}.
              </span>
              <span>{renderInlineFormatting(numbered[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

export function ChatbotInterface({
  profile,
  onUpdateProfile,
  activePermitId,
  onSelectPermit,
  onSwitchToVault,
  securedDocs,
  initialPrompt,
  onConsumeInitialPrompt,
}: ChatbotInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text:
        'Welcome to **LegalEase AI Assistant**. Ask me about **Scholarships (SSP/NSP)**, **BMTC/KSRTC Bus Pass applications**, **Aadhaar & PAN card creation**, **Citizen Complaint Registration**, or **Karnataka & India Business Permits**. I will evaluate your eligibility, list required documents, and guide you to verified government portals.',
      suggestedPermitIds: [
        'karnataka-ssp-scholarship',
        'bmtc-ksrtc-bus-pass',
        'aadhaar-enrolment-creation',
        'citizen-complaint-registration',
      ],
      eligibilitySummary: 'Ready for Assessment',
      timestampIso: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedMessages, setLastFailedMessages] = useState<ChatMessage[] | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  async function executeChatRequest(historyToSend: ChatMessage[]) {
    setErrorMessage(null);
    setLastFailedMessages(null);
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyToSend.slice(-14).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          context: {
            applicantMode: profile.applicantMode,
            state: profile.state,
            businessType: profile.businessType,
            activePermitId,
            verifiedDocs: securedDocs
              .filter((d) => d.verificationStatus !== 'invalid')
              .map((d) => `${d.documentType} (${d.verificationStatus})`),
          },
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : 'The AI service is temporarily busy. Please try again.'
        );
      }

      const aiMsg: ChatMessage = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: data.reply,
        suggestedPermitIds: Array.isArray(data.suggestedPermitIds) ? data.suggestedPermitIds : [],
        eligibilitySummary: data.eligibilitySummary || 'Informational',
        timestampIso: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setLastFailedMessages(historyToSend);
      setErrorMessage(err instanceof Error ? err.message : 'Unable to connect to assistant.');
    } finally {
      setIsSending(false);
    }
  }

  async function sendPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestampIso: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    await executeChatRequest(nextHistory);
  }

  useEffect(() => {
    if (initialPrompt) {
      const prompt = initialPrompt;
      onConsumeInitialPrompt();
      void sendPrompt(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  function handleResetChat() {
    setErrorMessage(null);
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        role: 'model',
        text:
          'Conversation cleared. Ask about Scholarships, Bus Pass applications, Aadhaar & PAN creation, Complaint Registration, or Karnataka Business Permits.',
        suggestedPermitIds: ['karnataka-ssp-scholarship', 'bmtc-ksrtc-bus-pass'],
        eligibilitySummary: 'Ready for Assessment',
        timestampIso: new Date().toISOString(),
      },
    ]);
  }

  const verifiedCount = securedDocs.filter((d) => d.verificationStatus === 'verified').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Context Rail */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Applicant Context</h2>
            <p className="mt-1 text-sm text-slate-600">
              Tailors AI guidance across citizen services, student schemes, and legal permits.
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Applicant Type</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'citizen', label: 'Citizen' },
                  { id: 'student', label: 'Student' },
                  { id: 'business', label: 'Business' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateProfile({ ...profile, applicantMode: mode.id })}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    profile.applicantMode === mode.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="chat-state"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Location / Jurisdiction
              </label>
              <div className="relative">
                <MapPin
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="chat-state"
                  type="text"
                  value={profile.state}
                  onChange={(e) => onUpdateProfile({ ...profile, state: e.target.value })}
                  placeholder="e.g., Karnataka — Bengaluru"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="chat-business"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Intended Activity / Purpose
              </label>
              <div className="relative">
                <Building2
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="chat-business"
                  type="text"
                  value={profile.businessType}
                  onChange={(e) => onUpdateProfile({ ...profile, businessType: e.target.value })}
                  placeholder="e.g., B.E. Student / Café / Consumer Dispute"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="chat-permit"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Focus Service or Permit
              </label>
              <select
                id="chat-permit"
                value={activePermitId}
                onChange={(e) => onSelectPermit(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              >
                {PERMIT_KNOWLEDGE_BASE.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortName} ({p.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
              <span className="font-medium text-slate-800">Vault Context Linked</span>
              <span className="font-mono tabular-nums text-slate-500">
                {verifiedCount} verified
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Verified documents from Interface 2 are referenced automatically without exposing raw
              Aadhaar or PAN numbers.
            </p>
            <button
              type="button"
              onClick={() => onSwitchToVault(activePermitId)}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              Open Document Verification Vault
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <p className="text-xs font-medium text-slate-700">Quick Citizen &amp; Permit Prompts</p>
          <div className="space-y-2">
            {STARTER_PROMPTS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isSending}
                onClick={() => void sendPrompt(item.prompt)}
                className="w-full text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 transition-colors"
              >
                <span className="block text-xs font-semibold text-slate-900">{item.label}</span>
                <span className="block text-xs text-slate-600 mt-0.5 line-clamp-2 leading-snug">
                  {item.prompt}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Conversational Interface */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[680px] max-h-[820px]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI Citizen Services &amp; Permit Assistant
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Scholarships, Bus Pass, Aadhaar &amp; PAN Creation, Complaint Registration, and Business Permits
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            New Chat
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const suggestedPermits = (msg.suggestedPermitIds || [])
              .map((id) => findPermitById(id))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                  <span className="font-medium text-slate-700">
                    {isUser ? 'You' : 'LegalEase Assistant'}
                  </span>
                  {!isUser && msg.eligibilitySummary && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.eligibilitySummary}</span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-3xl rounded-xl px-5 py-4 ${
                    isUser
                      ? 'bg-slate-900 text-white text-[15px] leading-relaxed'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {isUser ? msg.text : <SafeFormattedReply text={msg.text} />}
                </div>

                {!isUser && suggestedPermits.length > 0 && (
                  <div className="mt-3 w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {suggestedPermits.map((permit) => (
                      <div
                        key={permit.id}
                        className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span>{permit.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Verified {permit.lastVerified}</span>
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-slate-900">
                            {permit.shortName}
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                            {permit.issuingAuthority}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <a
                            href={permit.officialPortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                          >
                            Official Portal
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onSwitchToVault(permit.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Verify Documents
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex flex-col items-start">
              <div className="text-xs text-slate-500 mb-1.5">LegalEase Assistant</div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-5 py-4 text-sm text-slate-600">
                Checking eligibility rules, required documents, and official portals…
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800 flex flex-wrap items-center justify-between gap-3"
            >
              <span>{errorMessage}</span>
              {lastFailedMessages && (
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => void executeChatRequest(lastFailedMessages)}
                  className="px-3 py-1.5 text-xs font-medium text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-xl"
        >
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder="Ask about scholarships, bus pass, Aadhaar/PAN creation, complaints, or permits…"
              className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <span>Send</span>
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
