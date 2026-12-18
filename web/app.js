// LegalEase Dual-Interface Client Controller

let allPermits = [];
let currentUploadedFile = null;
let currentSampleText = null;
let currentSampleName = null;

document.addEventListener('DOMContentLoaded', () => {
  setupDropZone();
  loadPortalsDirectory();
  loadVaultRecords();
});

// Switch between Interface 1 (AI Chatbot), Interface 2 (Secure Doc & Eligibility), and Portals
function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(tab => tab.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active', 'bg-blue-600', 'text-white');
    btn.classList.add('text-slate-600');
  });

  const activeTab = document.getElementById(tabId);
  const activeBtn = document.getElementById('btn-' + tabId);

  if (activeTab) activeTab.classList.remove('hidden');
  if (activeBtn) {
    activeBtn.classList.add('active', 'bg-blue-600', 'text-white');
    activeBtn.classList.remove('text-slate-600');
  }
  if (tabId === 'tab-verify') {
    loadVaultRecords();
  }
}

// Drag & Drop File Zone
function setupDropZone() {
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  if (!dropZone || !fileInput) return;

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
  ['dragleave', 'dragend'].forEach(evt => {
    dropZone.addEventListener(evt, () => dropZone.classList.remove('dragover'));
  });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) {
      handleFileSelected(fileInput.files[0]);
    }
  });
}

function handleFileSelected(file) {
  currentUploadedFile = file;
  currentSampleText = null;
  currentSampleName = null;

  const nameDisplay = document.getElementById('selectedFileName');
  nameDisplay.classList.remove('hidden');
  nameDisplay.innerHTML = `<i class="fa-solid fa-file-circle-check mr-1"></i> Selected: <strong>${escapeHtml(file.name)}</strong> (${(file.size / 1024).toFixed(1)} KB)`;
}

function loadSample(sampleType) {
  currentUploadedFile = null;
  document.getElementById('fileInput').value = '';

  const nameDisplay = document.getElementById('selectedFileName');
  nameDisplay.classList.remove('hidden');

  if (sampleType === 'bbmp') {
    currentSampleName = 'bbmp_property_tax_2025_26.txt';
    currentSampleText = `BRUHAT BENGALURU MAHANAGARA PALIKE (BBMP)
SAS PROPERTY TAX RECEIPT / E-AASTHI
Assessment Year: 2025-26
Payment Status: PAID - Transaction ID: BBMP-TXN-98421094
SAS PID No: 084-W0124-19284
Ward No: 150 (Bellandur Ward), Zone: Mahadevapura
Owner Name: Ramesh Chandran
Contact Mobile: 9845012345
Premises Address: #45/2, Outer Ring Road, Bellandur, Bengaluru - 560103
Category: Non-Residential / Commercial Property Tax
Total Amount Paid: INR 24,500.00
This is a computer generated receipt verified under BBMP Act 2020.`;
    nameDisplay.innerHTML = `<i class="fa-solid fa-file-lines text-blue-600 mr-1"></i> Loaded Sample: <strong>BBMP Property Tax Receipt (SAS PID 2025-26)</strong>`;
  } else if (sampleType === 'commercial_rent') {
    currentSampleName = 'commercial_lease_bengaluru.txt';
    currentSampleText = `COMMERCIAL LEASE AGREEMENT
This agreement made on 10th October 2025 at Bengaluru between:
Lessor: Sri Ramesh Chandran, residing at Indiranagar, Bengaluru.
Lessee: Ajay Kumar, Proprietor of FreshBites Enterprises (email: ajay.kumar@example.in).
Premises Described: Commercial Ground Floor Shop measuring 850 sq.ft at #45/2, Outer Ring Road, Bellandur, Bengaluru - 560103.
Permitted Usage: Strictly for Commercial Trade and Office purposes.
Monthly Rent: INR 35,000/-
Lease Tenure: 36 Months (3 Years) commencing from 1st November 2025.`;
    nameDisplay.innerHTML = `<i class="fa-solid fa-file-lines text-emerald-600 mr-1"></i> Loaded Sample: <strong>Commercial Lease Deed (Bengaluru)</strong>`;
  } else if (sampleType === 'residential_rent') {
    currentSampleName = 'residential_tenancy_warning.txt';
    currentSampleText = `RESIDENTIAL TENANCY AGREEMENT
This agreement made on 1st September 2025 at Bengaluru between:
Lessor: Smt. Sunita Rao, Landlord
Lessee: Vikram Sharma, Tenant
Premises: Flat No. 302, Green Meadows Apartment, Jayanagar 4th Block, Bengaluru - 560011.
Permitted Usage: Exclusively for Residential purposes only. No commercial trade permitted on premises.
Lease Period: 11 Months.`;
    nameDisplay.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-amber-500 mr-1"></i> Loaded Sample: <strong>Residential Tenancy Deed (Zoning Risk Flag)</strong>`;
  } else if (sampleType === 'pan') {
    currentSampleName = 'pan_card_proprietorship.txt';
    currentSampleText = `INCOME TAX DEPARTMENT - GOVT. OF INDIA
PERMANENT ACCOUNT NUMBER (PAN CARD)
PAN No: ABCPA1234D
Name: ARYANAND KUMAR GUPTA
Aadhaar Linked: 4512 8890 1234
Mobile: +91-9880112233
Email: aryanand.gupta@example.com
Entity Type: Individual / Proprietorship`;
    nameDisplay.innerHTML = `<i class="fa-solid fa-id-card text-indigo-600 mr-1"></i> Loaded Sample: <strong>Proprietor PAN Card (with PII test)</strong>`;
  }
}

async function runVerification() {
  const verifyBtn = document.getElementById('verifyBtn');
  const resultsDiv = document.getElementById('verificationResults');
  const targetPortal = document.getElementById('targetPortalSelect').value;
  const storageMode = document.getElementById('storageModeSelect').value;
  const redactPii = document.getElementById('redactPiiToggle').checked;
  const passphrase = document.getElementById('vaultPassphrase').value;

  if (!currentUploadedFile && !currentSampleText) {
    alert('Please upload a document or select a quick test sample first.');
    return;
  }

  verifyBtn.disabled = true;
  verifyBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Securing & Verifying Document...`;

  try {
    const formData = new FormData();
    if (currentUploadedFile) {
      formData.append('file', currentUploadedFile);
    } else {
      const blob = new Blob([currentSampleText], { type: 'text/plain' });
      formData.append('file', blob, currentSampleName);
    }
    if (passphrase) {
      formData.append('passphrase', passphrase);
    }

    const params = new URLSearchParams({
      storage_mode: storageMode,
      redact_pii: redactPii ? 'true' : 'false'
    });
    if (targetPortal !== 'auto') {
      params.set('target_permit_id', targetPortal);
    }

    const res = await fetch(`/api/verify-document?${params.toString()}`, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Server returned error status: ${res.status}`);
    }

    const data = await res.json();
    renderVerificationResults(data);
    resultsDiv.classList.remove('hidden');
    resultsDiv.scrollIntoView({ behavior: 'smooth' });
    loadVaultRecords();
  } catch (err) {
    console.error(err);
    alert('Security / Verification Error: ' + err.message);
  } finally {
    verifyBtn.disabled = false;
    verifyBtn.innerHTML = `<i class="fa-solid fa-lock"></i> Secure, Verify & Check Eligibility`;
  }
}

function renderVerificationResults(data) {
  const container = document.getElementById('verificationResults');
  let html = '';

  // 1. Security Certificate Panel
  if (data.security_report) {
    const sec = data.security_report;
    const isVault = sec.storage_mode === 'ENCRYPTED_VAULT';
    html += `
      <div class="bg-slate-900 text-slate-100 rounded-2xl p-6 shadow-lg border border-slate-700">
        <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-700 pb-4">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full">
              <i class="fa-solid fa-shield-check mr-1"></i> ${sec.security_status.replace(/_/g, ' ')}
            </span>
            <h4 class="text-lg font-display font-bold text-white mt-1.5">Document Security &amp; Integrity Certificate</h4>
          </div>
          ${sec.vault_id ? `
            <div class="flex items-center gap-2">
              <span class="text-xs font-mono bg-blue-950 text-blue-200 border border-blue-700 px-3 py-1.5 rounded-lg">${sec.vault_id}</span>
              <button onclick="shredVaultDoc('${sec.vault_id}')" class="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold px-3 py-1.5 rounded-lg transition">
                <i class="fa-solid fa-fire mr-1"></i> Shred
              </button>
            </div>
          ` : `
            <span class="text-xs bg-amber-500/20 text-amber-300 border border-amber-400/30 px-3 py-1.5 rounded-lg font-semibold">
              <i class="fa-solid fa-broom mr-1"></i> Zero-Retention (Purged)
            </span>
          `}
        </div>

        <div class="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div class="bg-slate-800 p-3 rounded-xl border border-slate-700">
            <p class="text-[10px] text-slate-400 uppercase font-bold">File Signature</p>
            <p class="text-emerald-400 font-bold mt-1"><i class="fa-solid fa-check-double mr-1"></i> ${sec.file_signature_valid ? 'Verified' : 'Failed'}</p>
            <p class="text-[11px] text-slate-300 mt-0.5">${escapeHtml(sec.signature_details)}</p>
          </div>
          <div class="bg-slate-800 p-3 rounded-xl border border-slate-700">
            <p class="text-[10px] text-slate-400 uppercase font-bold">Encryption</p>
            <p class="text-blue-300 font-bold mt-1">${escapeHtml(sec.encryption_algorithm)}</p>
            <p class="text-[11px] text-slate-300 mt-0.5">${isVault ? (sec.passphrase_protected ? 'Passphrase Locked' : 'Master Vault Key') : 'Processed in RAM'}</p>
          </div>
          <div class="bg-slate-800 p-3 rounded-xl border border-slate-700">
            <p class="text-[10px] text-slate-400 uppercase font-bold">SHA-256 Fingerprint</p>
            <p class="font-mono text-[11px] text-amber-300 mt-1 break-all">${sec.sha256_fingerprint.slice(0, 32)}...</p>
          </div>
          <div class="bg-slate-800 p-3 rounded-xl border border-slate-700">
            <p class="text-[10px] text-slate-400 uppercase font-bold">PII Privacy Shield</p>
            <p class="text-white font-bold mt-1">${sec.pii_detected_count} Field(s) Masked</p>
            <p class="text-[11px] text-slate-300 mt-0.5">${sec.pii_types_redacted.length ? sec.pii_types_redacted.join(', ') : 'No sensitive PII exposed'}</p>
          </div>
        </div>

        <div class="mt-4 bg-slate-950/70 p-3.5 rounded-xl border border-slate-800">
          <p class="text-[10px] uppercase font-bold text-slate-400 mb-1.5">PII-Redacted Document Preview</p>
          <pre class="text-[11px] text-slate-300 whitespace-pre-wrap font-mono max-h-36 overflow-y-auto">${escapeHtml(sec.redacted_preview)}</pre>
        </div>
      </div>
    `;
  }

  // 2. Target Portal Audit OR General Eligibility View
  if (data.portal_audit) {
    const audit = data.portal_audit;
    const isAccepted = audit.is_document_accepted;
    html += `
      <div class="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-lg border border-blue-800">
        <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <span class="bg-blue-500/30 text-blue-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
              ⏱️ Sakala SLA: ${audit.sakala_sla_days} Days
            </span>
            <h3 class="text-2xl font-display font-bold mt-2">${audit.target_permit_name}</h3>
            <p class="text-slate-300 text-xs mt-1"><strong>Authority:</strong> ${audit.issuing_authority} (<em>${audit.statutory_act}</em>)</p>
          </div>
          <a href="${audit.official_portal}" target="_blank" class="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-5 py-3 rounded-xl shadow transition">
            Open Official Portal ↗
          </a>
        </div>

        <div class="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-white/10 p-3.5 rounded-xl">
            <p class="text-[10px] uppercase font-bold text-blue-200">Portal Acceptance</p>
            <p class="text-sm font-bold mt-1 ${isAccepted ? 'text-emerald-400' : 'text-rose-400'}">
              ${isAccepted ? '✓ Document Accepted' : '✗ Not Accepted for Portal'}
            </p>
            <p class="text-xs text-slate-200 mt-1">${audit.acceptance_role}</p>
          </div>
          <div class="bg-white/10 p-3.5 rounded-xl">
            <p class="text-[10px] uppercase font-bold text-blue-200">Readiness Score</p>
            <p class="text-sm font-bold mt-1 text-emerald-300">${audit.portal_readiness_percentage}% Complete</p>
            <div class="w-full bg-slate-800 rounded-full h-2 mt-2">
              <div class="bg-emerald-400 h-2 rounded-full" style="width: ${audit.portal_readiness_percentage}%"></div>
            </div>
          </div>
          <div class="bg-white/10 p-3.5 rounded-xl">
            <p class="text-[10px] uppercase font-bold text-blue-200">Eligibility Verdict</p>
            <p class="text-sm font-bold mt-1">${audit.portal_eligibility_verdict.replace(/_/g, ' ')}</p>
            <p class="text-xs text-slate-200 mt-1">Fees: ${audit.fee_structure}</p>
          </div>
        </div>
      </div>

      ${renderComplianceFlags(data.compliance_flags)}

      <div class="glass-card rounded-2xl p-6 shadow-sm">
        <h4 class="text-base font-display font-bold text-slate-900 mb-3">
          <i class="fa-solid fa-list-check text-blue-600 mr-1.5"></i> Required Document Checklist (${audit.target_permit_name})
        </h4>
        <div class="divide-y divide-slate-100">
          ${audit.checklist_audit.map(item => `
            <div class="py-3 flex justify-between items-center gap-3">
              <div>
                <p class="text-xs sm:text-sm font-semibold text-slate-800">${item.document_name}</p>
                <p class="text-[11px] text-slate-500">${item.notes}</p>
              </div>
              <span class="text-[11px] font-bold px-2.5 py-1 rounded-full ${item.status === 'SATISFIED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}">
                ${item.status}
              </span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="glass-card rounded-2xl p-5">
          <h4 class="text-sm font-bold text-slate-900 mb-2">📜 Eligibility Criteria &amp; Rules</h4>
          <ul class="space-y-1.5 text-xs text-slate-600">
            ${audit.portal_specific_rules.map(r => `<li>• ${r}</li>`).join('')}
          </ul>
        </div>
        <div class="glass-card rounded-2xl p-5">
          <h4 class="text-sm font-bold text-slate-900 mb-2">🚀 Portal Application Steps</h4>
          <ol class="space-y-1.5 text-xs text-slate-600">
            ${audit.portal_application_steps.map((s, idx) => `<li><strong>${idx + 1}.</strong> ${s}</li>`).join('')}
          </ol>
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="glass-card rounded-2xl p-6 shadow-sm">
        <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-blue-600">Document Verification Result</span>
            <h3 class="text-xl font-display font-bold text-slate-900 mt-0.5">${data.document_type}</h3>
            <p class="text-xs text-slate-500">File: <code>${escapeHtml(data.filename)}</code> | Confidence: ${(data.confidence_score * 100).toFixed(0)}%</p>
          </div>
          <span class="px-3.5 py-1.5 rounded-full text-xs font-bold ${data.verification_status === 'VERIFIED_VALID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
            ${data.verification_status.replace(/_/g, ' ')}
          </span>
        </div>

        <div class="mt-4 p-3 bg-blue-50 border border-blue-100 rounded-xl text-xs text-blue-900">
          <strong>Summary:</strong> ${data.summary}
        </div>

        <div class="mt-5">
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Extracted Entities</h4>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            ${data.extracted_entities.map(e => `
              <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <p class="text-[10px] uppercase font-bold text-slate-400">${e.field_name}</p>
                <p class="text-xs font-bold text-slate-800 mt-0.5">${escapeHtml(e.value)}</p>
              </div>
            `).join('')}
          </div>
        </div>

        ${renderComplianceFlags(data.compliance_flags)}

        <div class="mt-6">
          <h4 class="text-sm font-bold text-slate-900 mb-3">Eligible Statutory Permits &amp; Criteria</h4>
          <div class="space-y-3">
            ${data.associated_permits.map(p => `
              <div class="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <h5 class="text-xs sm:text-sm font-bold text-slate-900">${p.permit_name}</h5>
                    <span class="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">SLA: ${p.sakala_sla_days} Days</span>
                    <span class="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">${p.eligibility_verdict}</span>
                  </div>
                  <p class="text-xs text-emerald-700 font-medium mt-1">✓ Satisfies: ${p.satisfied_document} (${p.statutory_role})</p>
                  <p class="text-[11px] text-slate-600 mt-0.5"><strong>Remaining Required:</strong> ${p.remaining_documents_needed.join(', ')}</p>
                </div>
                <a href="${p.official_portal}" target="_blank" class="shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg">
                  Apply ↗
                </a>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
}

function renderComplianceFlags(flags) {
  if (!flags || !flags.length) return '';
  return `
    <div class="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-xl mt-4">
      <h4 class="text-xs font-bold text-amber-900 mb-1"><i class="fa-solid fa-triangle-exclamation mr-1"></i> Statutory Compliance Flags:</h4>
      <ul class="space-y-1 text-xs text-amber-800">
        ${flags.map(f => `<li>• ${escapeHtml(f)}</li>`).join('')}
      </ul>
    </div>
  `;
}

// Vault Records Management
async function loadVaultRecords() {
  const container = document.getElementById('vaultRecordsContainer');
  if (!container) return;

  try {
    const res = await fetch('/api/vault/records');
    const records = await res.json();
    if (!records.length) {
      container.innerHTML = `<p class="text-xs text-slate-400 italic">No documents currently stored in the AES-256-GCM encrypted vault. Upload a document in Encrypted Vault Mode above to see it here.</p>`;
      return;
    }

    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-100 text-slate-600 uppercase text-[10px]">
            <tr>
              <th class="px-3 py-2">Vault ID</th>
              <th class="px-3 py-2">Document</th>
              <th class="px-3 py-2">SHA-256</th>
              <th class="px-3 py-2">Protection</th>
              <th class="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${records.map(r => `
              <tr>
                <td class="px-3 py-2.5 font-mono font-bold text-blue-700">${r.vault_id}</td>
                <td class="px-3 py-2.5"><strong>${escapeHtml(r.filename)}</strong><br><span class="text-[10px] text-slate-400">${r.document_type}</span></td>
                <td class="px-3 py-2.5 font-mono text-[10px] text-slate-500">${r.sha256_fingerprint.slice(0, 16)}...</td>
                <td class="px-3 py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">${r.passphrase_protected ? 'Passphrase + AES-256' : 'Vault Key AES-256'}</span></td>
                <td class="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                  <button onclick="verifyIntegrityVaultDoc('${r.vault_id}')" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold px-2.5 py-1 rounded">
                    <i class="fa-solid fa-fingerprint"></i> Tamper Check
                  </button>
                  <button onclick="decryptVaultDoc('${r.vault_id}', ${r.passphrase_protected})" class="bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-2.5 py-1 rounded">
                    <i class="fa-solid fa-unlock"></i> Decrypt
                  </button>
                  <button onclick="shredVaultDoc('${r.vault_id}')" class="bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold px-2.5 py-1 rounded">
                    <i class="fa-solid fa-trash"></i> Shred
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p class="text-xs text-rose-600">Could not load vault records.</p>`;
  }
}

async function verifyIntegrityVaultDoc(vaultId) {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.pdf,.docx,.txt';
  picker.onchange = async () => {
    if (!picker.files.length) return;
    const formData = new FormData();
    formData.append('file', picker.files[0]);
    const res = await fetch(`/api/vault/verify-integrity/${vaultId}`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert('Integrity check error: ' + (data.detail || res.status));
      return;
    }
    if (data.integrity_verified) {
      alert(`✅ INTACT & UNMODIFIED\nVault ID: ${data.vault_id}\nSHA-256 matches: ${data.computed_sha256}`);
    } else {
      alert(`⚠️ TAMPER DETECTED!\nExpected: ${data.expected_sha256}\nComputed: ${data.computed_sha256}`);
    }
  };
  picker.click();
}

async function decryptVaultDoc(vaultId, needsPassphrase) {
  let passphrase = '';
  if (needsPassphrase) {
    passphrase = prompt('Enter the passphrase used to lock this document:') || '';
    if (!passphrase) return;
  }

  const formData = new FormData();
  if (passphrase) formData.append('passphrase', passphrase);

  const res = await fetch(`/api/vault/decrypt/${vaultId}`, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert('Decryption failed: ' + (err.detail || res.status));
    return;
  }

  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : `${vaultId}.bin`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function shredVaultDoc(vaultId) {
  if (!confirm(`Permanently shred and delete ${vaultId} from the encrypted vault?`)) return;
  const res = await fetch(`/api/vault/shred/${vaultId}`, { method: 'DELETE' });
  if (res.ok) {
    loadVaultRecords();
  }
}

// Eligibility Engine (inside Interface 1)
async function runEligibilityCheck() {
  const profile = {
    activity_type: document.getElementById('el_activity').value,
    state: "Karnataka",
    city: document.getElementById('el_city').value,
    business_structure: document.getElementById('el_structure').value,
    annual_turnover_inr: parseFloat(document.getElementById('el_turnover').value) || 0,
    employee_count: parseInt(document.getElementById('el_employees').value) || 0,
    premises_type: document.getElementById('el_premises').value,
    floor_area_sqft: parseFloat(document.getElementById('el_area').value) || 500,
    involves_food_handling: document.getElementById('el_food').checked,
    is_interstate_trade: document.getElementById('el_interstate').checked,
    generates_industrial_waste: document.getElementById('el_industrial').checked,
    building_height_meters: parseFloat(document.getElementById('el_height').value) || 3.0
  };

  const resDiv = document.getElementById('eligibilityResults');
  resDiv.classList.remove('hidden');
  resDiv.innerHTML = `<div class="p-3 text-center text-xs text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Evaluating rules...</div>`;

  try {
    const res = await fetch('/api/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile)
    });
    const data = await res.json();

    resDiv.innerHTML = `
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs space-y-3">
        <p class="font-bold text-blue-950">${data.summary}</p>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-white p-2 rounded-lg border"><span class="text-[10px] text-slate-400 block">Mandatory</span><strong class="text-rose-600 text-base">${data.mandatory_permits.length}</strong></div>
          <div class="bg-white p-2 rounded-lg border"><span class="text-[10px] text-slate-400 block">Conditional</span><strong class="text-amber-600 text-base">${data.conditional_permits.length}</strong></div>
          <div class="bg-white p-2 rounded-lg border"><span class="text-[10px] text-slate-400 block">Sakala SLA</span><strong class="text-blue-600 text-base">${data.estimated_total_sla_days}d</strong></div>
        </div>
        <div class="space-y-2">
          ${data.mandatory_permits.map(p => `
            <div class="bg-white p-3 rounded-lg border border-slate-200">
              <div class="flex justify-between items-start gap-2">
                <strong class="text-slate-900">${p.permit_name}</strong>
                <a href="${p.official_portal}" target="_blank" class="text-blue-600 font-semibold shrink-0">Portal ↗</a>
              </div>
              <p class="text-[11px] text-rose-700 mt-0.5">${p.reason}</p>
              <p class="text-[10px] text-slate-500 mt-1">Docs: ${p.required_documents.slice(0, 3).join(', ')}</p>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } catch (err) {
    resDiv.innerHTML = `<div class="p-3 bg-rose-50 text-rose-700 rounded-xl text-xs">Error: ${err.message}</div>`;
  }
}

// AI Chatbot Logic (Interface 1)
async function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;

  input.value = '';
  appendUserMessage(msg);

  const chatContainer = document.getElementById('chatMessages');
  const loaderId = 'loader-' + Date.now();
  const loaderDiv = document.createElement('div');
  loaderDiv.id = loaderId;
  loaderDiv.className = 'flex items-start gap-3';
  loaderDiv.innerHTML = `
    <div class="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">LE</div>
    <div class="bg-white p-3 rounded-2xl border border-slate-200 text-xs text-slate-500">
      <i class="fa-solid fa-spinner fa-spin mr-1"></i> Checking statutory eligibility rules...
    </div>
  `;
  chatContainer.appendChild(loaderDiv);
  chatContainer.scrollTop = chatContainer.scrollHeight;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg })
    });
    const data = await res.json();
    loaderDiv.remove();
    appendAssistantMessage(data.reply, data.official_links);
  } catch (err) {
    loaderDiv.remove();
    appendAssistantMessage('Error querying LegalEase backend. Please make sure the server is running.', []);
  }
}

function askQuestion(text) {
  document.getElementById('chatInput').value = text;
  sendChatMessage();
}

function appendUserMessage(text) {
  const chatContainer = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'flex items-start justify-end gap-3';
  div.innerHTML = `
    <div class="bg-blue-600 text-white p-3 rounded-2xl rounded-tr-sm text-xs sm:text-sm max-w-md leading-relaxed shadow-sm">${escapeHtml(text)}</div>
    <div class="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">YOU</div>
  `;
  chatContainer.appendChild(div);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

function appendAssistantMessage(replyMarkdown, links) {
  const chatContainer = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'flex items-start gap-3';

  const safeMarkdown = escapeHtml(replyMarkdown);
  const formatted = safeMarkdown
    .replace(/^### (.*$)/gim, '<h4 class="font-bold text-slate-900 mt-2 mb-1">$1</h4>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gim, '<a href="$2" target="_blank" class="text-blue-600 underline">$1</a>')
    .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/gim, '<em>$1</em>')
    .replace(/\n/gim, '<br>');

  const linksHtml = (links && links.length) ? `
    <div class="mt-3 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
      ${links.map(l => `
        <a href="${l.url}" target="_blank" class="inline-flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-blue-200">
          ↗ ${l.name}
        </a>
      `).join('')}
    </div>
  ` : '';

  div.innerHTML = `
    <div class="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">LE</div>
    <div class="bg-white p-3.5 rounded-2xl rounded-tl-sm border border-slate-200 shadow-sm max-w-xl text-xs sm:text-sm leading-relaxed text-slate-800">
      <div>${formatted}</div>
      ${linksHtml}
    </div>
  `;
  chatContainer.appendChild(div);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

// Portals Directory
async function loadPortalsDirectory() {
  const grid = document.getElementById('portalsGrid');
  if (!grid) return;
  try {
    const res = await fetch('/api/permits');
    allPermits = await res.json();
    renderPortals(allPermits);
  } catch (e) {
    console.error('Could not fetch permits directory', e);
  }
}

function renderPortals(permits) {
  const grid = document.getElementById('portalsGrid');
  if (!grid) return;
  grid.innerHTML = permits.map(p => `
    <div class="glass-card rounded-2xl p-5 shadow-sm flex flex-col justify-between">
      <div>
        <div class="flex justify-between items-start gap-2">
          <div>
            <h4 class="text-sm font-bold text-slate-900">${p.name}</h4>
            <p class="text-xs text-slate-500 mt-0.5">${p.issuing_authority}</p>
          </div>
          <span class="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full shrink-0">SLA: ${p.sakala_sla_days || 'N/A'}d</span>
        </div>
        <p class="text-xs text-slate-600 mt-2">${p.description}</p>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
        <span class="text-emerald-600 font-medium text-[11px]">✓ Verified ${p.last_verified}</span>
        <a href="${p.official_portal}" target="_blank" class="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1.5 rounded-lg">Official Portal ↗</a>
      </div>
    </div>
  `).join('');
}

function filterPortals() {
  const query = document.getElementById('portalSearchInput').value.toLowerCase();
  const filtered = allPermits.filter(p =>
    p.name.toLowerCase().includes(query) ||
    p.issuing_authority.toLowerCase().includes(query) ||
    p.statutory_act.toLowerCase().includes(query)
  );
  renderPortals(filtered);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.innerText = str ?? '';
  return div.innerHTML;
}
