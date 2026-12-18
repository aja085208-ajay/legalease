import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  PERMIT_KNOWLEDGE_BASE,
  evaluateEligibilityRules,
  findPermitById,
} from './src/data/permits.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Copy .env.example to .env, set GEMINI_API_KEY, and restart the server.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  return (
    status === 503 ||
    status === 429 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('timed out') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

function formatGeminiApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  let parsedMessage = raw;
  let code = (error as { status?: number })?.status || 500;

  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(raw.slice(jsonStart));
      if (parsed?.error?.message) parsedMessage = String(parsed.error.message);
      if (typeof parsed?.error?.code === 'number') code = parsed.error.code;
    }
  } catch {
    // Keep raw message if not JSON
  }

  if (parsedMessage.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: parsedMessage };
  }
  if (code === 503 || parsedMessage.includes('high demand') || parsedMessage.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'The AI service is temporarily busy due to high demand. Please wait a moment and click Retry.',
    };
  }
  if (parsedMessage.includes('timed out')) {
    return {
      status: 504,
      message: 'The AI request took too long to respond. Please click Retry.',
    };
  }
  if (code === 429 || parsedMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached on the AI service. Please wait a few seconds and try again.',
    };
  }
  if (code === 403 || code === 400 || parsedMessage.includes('API_KEY_INVALID') || parsedMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Invalid or missing GEMINI_API_KEY. Verify your API key in .env (local) or Settings > Secrets.',
    };
  }

  return { status: code >= 400 && code < 600 ? code : 500, message: parsedMessage };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  params: {
    contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
    config: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'];
  }
) {
  const modelPlan = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 15000 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 15000 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 20000 },
  ];

  let lastError: unknown;
  for (let i = 0; i < modelPlan.length; i += 1) {
    const step = modelPlan[i];
    try {
      const nextConfig = {
        ...params.config,
        thinkingConfig: { thinkingLevel: step.thinkingLevel },
      };
      return await withTimeout(
        ai.models.generateContent({
          model: step.model,
          contents: params.contents,
          config: nextConfig,
        }),
        step.timeoutMs,
        step.model
      );
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || i === modelPlan.length - 1) {
        throw err;
      }
      await sleep(500 * (i + 1));
    }
  }
  throw lastError;
}

function buildKnowledgeContext(): string {
  return PERMIT_KNOWLEDGE_BASE.map((p) => {
    const docs = p.requiredDocuments
      .map((d) => `  - [${d.mandatory ? 'Mandatory' : 'Optional'}] ${d.label} (${d.acceptedExamples.join(', ')})`)
      .join('\n');
    const rules = p.eligibilityCriteria.map((c) => `  - ${c}`).join('\n');
    const steps = p.applicationSteps.map((s, idx) => `  ${idx + 1}. ${s}`).join('\n');
    return `Permit ID: ${p.id}
Name: ${p.name}
Category: ${p.category}
Jurisdiction: ${p.jurisdiction}
Issuing Authority: ${p.issuingAuthority}
Official Portal: ${p.officialPortalName} (${p.officialPortalUrl})
Last Verified: ${p.lastVerified}
Estimated Fee: ${p.feeEstimate}
Processing Time: ${p.processingTimeline}
Eligibility Criteria:\n${rules}
Required Documents:\n${docs}
Application Steps:\n${steps}`;
  }).join('\n\n---\n\n');
}

const KNOWLEDGE_CONTEXT = buildKnowledgeContext();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/permits', (_req, res) => {
    res.json({ permits: PERMIT_KNOWLEDGE_BASE });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body ?? {};
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0 || messages.length > 40) {
        res.status(400).json({ error: 'Messages array must contain between 1 and 40 turns.' });
        return;
      }

      const context = body.context && typeof body.context === 'object' ? body.context : {};
      const state = typeof context.state === 'string' ? context.state.slice(0, 80) : 'Karnataka';
      const businessType =
        typeof context.businessType === 'string' ? context.businessType.slice(0, 100) : 'Not specified';
      const verifiedDocs = Array.isArray(context.verifiedDocs)
        ? context.verifiedDocs.filter((d: unknown): d is string => typeof d === 'string').slice(0, 20)
        : [];
      const activePermitId =
        typeof context.activePermitId === 'string' ? context.activePermitId.slice(0, 80) : '';
      const applicantMode =
        typeof context.applicantMode === 'string' ? context.applicantMode.slice(0, 32) : 'citizen';

      const systemInstruction = `You are LegalEase, an AI-powered Indian citizen services, legal permit eligibility, and compliance assistant (with primary coverage in Karnataka).

Your role:
- Help users with:
  1. **Scholarships** (Karnataka State Scholarship Portal SSP, Vidyasiri, National Scholarship Portal NSP — income limits, caste/income RD certificates, bonafide, NPCI Aadhaar-bank seeding).
  2. **Bus Pass Applications** (BMTC Bengaluru & KSRTC Karnataka student, general, and senior citizen passes via Seva Sindhu).
  3. **Aadhaar & PAN Card Creation** (new Aadhaar enrolment via UIDAI Aadhaar Seva Kendra, Instant e-PAN & Form 49A via Income Tax / Protean NSDL / UTIITSL).
  4. **Complaint Registration** (Karnataka Janaspandana IPGRS, CPGRAMS, National Consumer Helpline, Cyber Crime Portal 1930 — routing to the right portal and drafting clear, formal grievance petitions when asked).
  5. **Business & Legal Permits** (BBMP Trade License, Karnataka Shops & Establishments, FSSAI Food License, GST, Udyam MSME, KSPCB Pollution Consent, Fire NOC).
- Assess preliminary eligibility clearly as Eligible, Conditionally Eligible, or Needs Additional Information.
- Provide structured checklists of required documents, eligibility conditions, step-by-step application procedures, and verified official government portal URLs.
- Clarify that LegalEase provides informational guidance based on verified government guidelines and does not issue official documents/permits or replace statutory authorities.
- Protect user privacy: never ask users to paste full Aadhaar or bank numbers in chat; direct them to the Document Verification & Eligibility tab for encrypted verification with automatic PII masking.

Active User Profile Context:
- Applicant Mode: ${applicantMode}
- Location / State: ${state}
- Business / Activity Type: ${businessType}
- Active Target Service/Permit: ${activePermitId || 'Not selected'}
- Verified Documents in Vault: ${verifiedDocs.length > 0 ? verifiedDocs.join(', ') : 'None uploaded yet'}

Verified Knowledge Base (Reference this accurately):
${KNOWLEDGE_CONTEXT}

Output Format Requirements:
Return valid JSON matching the schema with:
- reply: Clear, well-structured markdown prose (use concise headings, bulleted document checklists, and official portal links).
- suggestedPermitIds: Array of matching permit IDs from the knowledge base (e.g. ["bbmp-trade-license", "fssai-food-license"]).
- eligibilitySummary: One-line summary of the user's current status ("Eligible", "Needs More Info", "Action Required", or "Informational").`;

      const contents = messages
        .filter(
          (m: unknown): m is { role: string; text: string } =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as { role?: unknown }).role === 'string' &&
            typeof (m as { text?: unknown }).text === 'string'
        )
        .map((m: { role: string; text: string }) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text.slice(0, 4000) }],
        }));

      if (contents.length === 0) {
        res.status(400).json({ error: 'At least one valid message is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await generateWithRetryAndFallback(ai, {
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              suggestedPermitIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              eligibilitySummary: { type: Type.STRING },
            },
            required: ['reply', 'suggestedPermitIds', 'eligibilitySummary'],
          },
        },
      });

      const rawText = (response?.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const validIds = Array.isArray(parsed.suggestedPermitIds)
        ? parsed.suggestedPermitIds.filter((id: unknown) => typeof id === 'string' && Boolean(findPermitById(id)))
        : [];

      res.json({
        reply: typeof parsed.reply === 'string' ? parsed.reply : 'Unable to generate guidance.',
        suggestedPermitIds: validIds,
        eligibilitySummary:
          typeof parsed.eligibilitySummary === 'string' ? parsed.eligibilitySummary : 'Informational',
      });
    } catch (error) {
      console.error('Chat API error:', error);
      const formatted = formatGeminiApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/verify-document', async (req, res) => {
    try {
      const body = req.body ?? {};
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 200) : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const sha256Hash = typeof body.sha256Hash === 'string' ? body.sha256Hash.trim() : '';
      const targetPermitId =
        typeof body.targetPermitId === 'string' ? body.targetPermitId.trim().slice(0, 80) : 'bbmp-trade-license';
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data : '';
      const textContent = typeof body.textContent === 'string' ? body.textContent.slice(0, 20000) : '';

      if (!fileName || !ALLOWED_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported file type. Upload PNG, JPG, WEBP, PDF, or TXT documents.',
        });
        return;
      }

      if (!/^[a-f0-9]{64}$/.test(sha256Hash)) {
        res.status(400).json({ error: 'Valid SHA-256 cryptographic digest is required.' });
        return;
      }

      if (!base64Data && !textContent) {
        res.status(400).json({ error: 'Document content is required for verification.' });
        return;
      }

      // Limit base64 length (~12 MB binary -> ~16M chars)
      if (base64Data.length > 16_000_000) {
        res.status(400).json({ error: 'Document exceeds 12 MB upload limit.' });
        return;
      }

      const applicant = body.applicantContext && typeof body.applicantContext === 'object' ? body.applicantContext : {};
      const state = typeof applicant.state === 'string' ? applicant.state.slice(0, 80) : 'Karnataka';
      const businessType =
        typeof applicant.businessType === 'string' ? applicant.businessType.slice(0, 100) : 'Commercial Retail / Café';
      const premisesType =
        applicant.premisesType === 'owned' || applicant.premisesType === 'home_office'
          ? applicant.premisesType
          : 'rented';
      const annualTurnoverLakhs =
        typeof applicant.annualTurnoverLakhs === 'number' && Number.isFinite(applicant.annualTurnoverLakhs)
          ? Math.max(0, Math.min(100000, applicant.annualTurnoverLakhs))
          : 15;
      const employeeCount =
        typeof applicant.employeeCount === 'number' && Number.isFinite(applicant.employeeCount)
          ? Math.max(0, Math.min(10000, Math.round(applicant.employeeCount)))
          : 5;
      const annualFamilyIncomeLakhs =
        typeof applicant.annualFamilyIncomeLakhs === 'number' && Number.isFinite(applicant.annualFamilyIncomeLakhs)
          ? Math.max(0, Math.min(1000, applicant.annualFamilyIncomeLakhs))
          : 2.0;
      const busPassCategory =
        applicant.busPassCategory === 'general' || applicant.busPassCategory === 'senior_citizen'
          ? applicant.busPassCategory
          : 'student';
      const complaintCategory =
        applicant.complaintCategory === 'consumer' ||
        applicant.complaintCategory === 'municipal' ||
        applicant.complaintCategory === 'cyber'
          ? applicant.complaintCategory
          : 'public_service';

      const existingVerifiedDocTypes = Array.isArray(body.existingVerifiedDocTypes)
        ? body.existingVerifiedDocTypes.filter((d: unknown): d is string => typeof d === 'string').slice(0, 20)
        : [];

      const targetPermit = findPermitById(targetPermitId) || PERMIT_KNOWLEDGE_BASE[0];

      const verificationPrompt = `Analyze this uploaded compliance or citizen service document for LegalEase India verification.

Target Permit / Service: ${targetPermit.name} (${targetPermit.jurisdiction})
File Name: ${fileName}
Cryptographic SHA-256 Digest: ${sha256Hash}

Perform these checks carefully:
1. Classify the document into one canonical docCategory:
   - "identity_proof" (Aadhaar, Passport, Voter ID, Driving License)
   - "pan_card" (PAN Card)
   - "premises_proof" (Rental Agreement, Lease Deed, Sale Deed, Electricity Bill, Khata)
   - "property_tax_receipt" (Municipal Property Tax Receipt, Khata Extract)
   - "owner_noc" (Property Owner No Objection Certificate)
   - "incorporation_proof" (Certificate of Incorporation, Partnership Deed, GST Certificate)
   - "food_safety_plan" (FSMS Plan, Kitchen Layout Plan, Water Test Report)
   - "bank_proof" (Bank Statement, Bank Passbook, Cancelled Cheque)
   - "project_report" (Industrial Project Report, Process Flow, Capital Certificate)
   - "fire_equipment_report" (Fire Safety Installation Report / Checklist)
   - "income_caste_cert" (Income Certificate, Caste Certificate, Nadakacheri RD Certificate)
   - "bonafide_cert" (School/College Bonafide Certificate, Student ID Card, College Fee Receipt)
   - "marks_card" (SSLC, PUC, Semester or Qualifying Academic Marks Card)
   - "dob_proof" (Birth Certificate, SSLC Certificate, Passport for Date of Birth)
   - "complaint_evidence" (Invoice, Payment Receipt, Transaction Screenshot, Grievance Petition, Prior Application Slip)
   - "other" (Unrelated, blank, or unrecognizable document)
2. Assess document authenticity indicators & completeness:
   - Are expected authority headers, stamps/signatures, dates, and mandatory identifiers visible/legible?
   - Set verificationStatus: "verified" if valid & clearly legible for legal permit filing, "needs_review" if partially illegible, expired, or missing secondary stamp/signature, or "invalid" if unrelated/blank/corrupted.
   - Set confidenceLabel: "High", "Medium", or "Low".
3. PRIVACY PROTECTION (MANDATORY):
   - NEVER output raw Aadhaar, PAN, passport, or bank account numbers in any field!
   - Always mask identifiers (e.g., "XXXX-XXXX-4821", "ABCDE****F", "ACCT-****9012", or "Not Visible").
   - Summarize findings concisely (up to 5 bullet strings, max 180 chars each).`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (mimeType === 'text/plain' && textContent) {
        parts.push({ text: `${verificationPrompt}\n\nDocument Text Content:\n${textContent}` });
      } else if (base64Data) {
        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
        parts.push({ text: verificationPrompt });
      }

      const ai = getGeminiClient();
      const aiResponse = await generateWithRetryAndFallback(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              docCategory: {
                type: Type.STRING,
                enum: [
                  'identity_proof',
                  'pan_card',
                  'premises_proof',
                  'property_tax_receipt',
                  'owner_noc',
                  'incorporation_proof',
                  'food_safety_plan',
                  'bank_proof',
                  'project_report',
                  'fire_equipment_report',
                  'income_caste_cert',
                  'bonafide_cert',
                  'marks_card',
                  'dob_proof',
                  'complaint_evidence',
                  'other',
                ],
              },
              documentType: { type: Type.STRING },
              verificationStatus: {
                type: Type.STRING,
                enum: ['verified', 'needs_review', 'invalid'],
              },
              confidenceLabel: {
                type: Type.STRING,
                enum: ['High', 'Medium', 'Low'],
              },
              issuingAuthority: { type: Type.STRING },
              maskedIdentifier: { type: Type.STRING },
              holderName: { type: Type.STRING },
              validitySummary: { type: Type.STRING },
              findings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'docCategory',
              'documentType',
              'verificationStatus',
              'confidenceLabel',
              'issuingAuthority',
              'maskedIdentifier',
              'holderName',
              'validitySummary',
              'findings',
            ],
          },
        },
      });

      const parsed = JSON.parse((aiResponse?.text ?? '{}').trim());

      const verifiedSet = new Set<string>(existingVerifiedDocTypes);
      if (parsed.verificationStatus !== 'invalid' && parsed.docCategory && parsed.docCategory !== 'other') {
        verifiedSet.add(parsed.docCategory);
        if (parsed.docCategory === 'pan_card') {
          verifiedSet.add('identity_proof');
        }
        if (parsed.documentType) {
          verifiedSet.add(String(parsed.documentType));
        }
      }

      const eligibility = evaluateEligibilityRules({
        permitId: targetPermit.id,
        state,
        businessType,
        premisesType,
        annualTurnoverLakhs,
        employeeCount,
        annualFamilyIncomeLakhs,
        busPassCategory,
        complaintCategory,
        verifiedDocTypes: Array.from(verifiedSet),
      });

      res.json({
        verification: {
          docCategory: String(parsed.docCategory || 'other').slice(0, 60),
          documentType: String(parsed.documentType || 'Uploaded Document').slice(0, 100),
          verificationStatus:
            parsed.verificationStatus === 'verified' ||
            parsed.verificationStatus === 'needs_review' ||
            parsed.verificationStatus === 'invalid'
              ? parsed.verificationStatus
              : 'needs_review',
          confidenceLabel:
            parsed.confidenceLabel === 'High' ||
            parsed.confidenceLabel === 'Medium' ||
            parsed.confidenceLabel === 'Low'
              ? parsed.confidenceLabel
              : 'Medium',
          issuingAuthority: String(parsed.issuingAuthority || 'Unverified Issuer').slice(0, 160),
          maskedIdentifier: String(parsed.maskedIdentifier || 'Masked / Redacted').slice(0, 64),
          holderName: String(parsed.holderName || 'Applicant').slice(0, 120),
          validitySummary: String(parsed.validitySummary || 'Checked on upload').slice(0, 160),
          findings: Array.isArray(parsed.findings)
            ? parsed.findings.slice(0, 8).map((f: unknown) => String(f).slice(0, 240))
            : [],
          piiRedacted: true,
        },
        eligibility,
      });
    } catch (error) {
      console.error('Document verification error:', error);
      const formatted = formatGeminiApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/check-eligibility', (req, res) => {
    try {
      const body = req.body ?? {};
      const permitId = typeof body.permitId === 'string' ? body.permitId : 'bbmp-trade-license';
      const state = typeof body.state === 'string' ? body.state.slice(0, 80) : 'Karnataka';
      const businessType =
        typeof body.businessType === 'string' ? body.businessType.slice(0, 100) : 'Commercial Retail';
      const premisesType =
        body.premisesType === 'owned' || body.premisesType === 'home_office' ? body.premisesType : 'rented';
      const annualTurnoverLakhs =
        typeof body.annualTurnoverLakhs === 'number' && Number.isFinite(body.annualTurnoverLakhs)
          ? Math.max(0, Math.min(100000, body.annualTurnoverLakhs))
          : 15;
      const employeeCount =
        typeof body.employeeCount === 'number' && Number.isFinite(body.employeeCount)
          ? Math.max(0, Math.min(10000, Math.round(body.employeeCount)))
          : 5;
      const verifiedDocTypes = Array.isArray(body.verifiedDocTypes)
        ? body.verifiedDocTypes.filter((d: unknown): d is string => typeof d === 'string').slice(0, 20)
        : [];
      const annualFamilyIncomeLakhs =
        typeof body.annualFamilyIncomeLakhs === 'number' && Number.isFinite(body.annualFamilyIncomeLakhs)
          ? Math.max(0, Math.min(1000, body.annualFamilyIncomeLakhs))
          : 2.0;
      const busPassCategory =
        body.busPassCategory === 'general' || body.busPassCategory === 'senior_citizen'
          ? body.busPassCategory
          : 'student';
      const complaintCategory =
        body.complaintCategory === 'consumer' ||
        body.complaintCategory === 'municipal' ||
        body.complaintCategory === 'cyber'
          ? body.complaintCategory
          : 'public_service';

      const eligibility = evaluateEligibilityRules({
        permitId,
        state,
        businessType,
        premisesType,
        annualTurnoverLakhs,
        employeeCount,
        annualFamilyIncomeLakhs,
        busPassCategory,
        complaintCategory,
        verifiedDocTypes,
      });

      res.json({ eligibility });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to evaluate eligibility.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LegalEase server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
