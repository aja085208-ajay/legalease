from fastapi import FastAPI, HTTPException, Query, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from typing import List, Optional
from pathlib import Path
import json

from .models import (
    UserProfileInput,
    EligibilityAssessmentResponse,
    ChatRequest,
    ChatResponse,
    DocumentVerificationResult,
    VaultRecord
)
from .rules_engine import EligibilityRulesEngine
from .nlp_engine import NLPEngine
from .document_verifier import DocumentVerifierEngine
from .security import DocumentSecurityManager, DocumentSecurityError

app = FastAPI(
    title="LegalEase API",
    description="AI-Powered Legal Permit Eligibility and Guidance System for India (Karnataka prototype)",
    version="1.0.0"
)

# Enable CORS for frontend clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).parent.parent
DATA_PATH = BASE_DIR / "data" / "permits.json"
WEB_DIR = BASE_DIR / "web"

rules_engine = EligibilityRulesEngine(DATA_PATH)
nlp_engine = NLPEngine(DATA_PATH)
doc_verifier = DocumentVerifierEngine(DATA_PATH)
security_manager = DocumentSecurityManager(BASE_DIR / "vault")

if WEB_DIR.exists():
    app.mount("/web", StaticFiles(directory=str(WEB_DIR)), name="web")

@app.get("/")
def serve_index():
    index_file = WEB_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "project": "LegalEase",
        "description": "AI-Powered Legal Permit Eligibility and Guidance System for India",
        "institution": "Dr. Ambedkar Institute of Technology (Dept of ISE)",
        "docs_url": "/docs",
        "status": "operational"
    }

@app.get("/api/health")
def health_check():
    return {"status": "ok", "loaded_permits": len(rules_engine.permits)}

@app.get("/api/permits")
def get_permits(category: Optional[str] = None):
    permits = rules_engine.permits
    if category:
        permits = [p for p in permits if p.get("category", "").lower() == category.lower()]
    return permits

@app.get("/api/permits/{permit_id}")
def get_permit_by_id(permit_id: str):
    for p in rules_engine.permits:
        if p["id"] == permit_id:
            return p
    raise HTTPException(status_code=404, detail=f"Permit with ID '{permit_id}' not found.")

@app.post("/api/assess", response_model=EligibilityAssessmentResponse)
def assess_eligibility(profile: UserProfileInput):
    """
    Evaluates applicant business parameters against statutory rules.
    Returns mandatory approvals, conditional approvals, checklists, and Sakala SLAs.
    """
    return rules_engine.evaluate(profile)

@app.post("/api/chat", response_model=ChatResponse)
def conversational_guidance(request: ChatRequest):
    """
    Processes natural language inquiries, identifies relevant permits,
    and returns statutory explanations and verified government portal links.
    """
    return nlp_engine.generate_chat_response(request)

@app.post("/api/verify-document", response_model=DocumentVerificationResult)
async def verify_uploaded_document(
    file: UploadFile = File(...),
    target_permit_id: Optional[str] = Query(None, description="Optional target portal/permit ID (e.g. bbmp_trade_license, karnataka_shops_act)"),
    storage_mode: str = Query("encrypted_vault", description="'encrypted_vault' (AES-256-GCM at rest) or 'zero_retention' (purge raw bytes immediately)"),
    redact_pii: bool = Query(True, description="Mask Aadhaar, PAN, Mobile, and Email identifiers in output preview"),
    passphrase: Optional[str] = Form(None, description="Optional passphrase for PBKDF2-SHA256 + AES-256-GCM vault lock")
):
    """
    Validates file magic bytes & size, secures the document (AES-256-GCM encryption + SHA-256 hash + PII masking),
    extracts text, classifies the document, flags compliance issues, and evaluates statutory permit eligibility.
    """
    contents = await file.read()
    safe_filename = security_manager.sanitize_filename(file.filename)
    is_valid, reason = security_manager.validate_file(contents, safe_filename)
    if not is_valid:
        raise HTTPException(status_code=400, detail=f"Security validation failed: {reason}")

    raw_text = doc_verifier.extract_text_from_bytes(contents, safe_filename)
    if not raw_text:
        raise HTTPException(status_code=400, detail="Unable to extract readable text from document.")
    
    result = doc_verifier.analyze_document(raw_text, safe_filename, target_permit_id=target_permit_id)
    result.security_report = security_manager.process_and_secure(
        file_bytes=contents,
        filename=safe_filename,
        extracted_text=raw_text,
        doc_type=result.document_type,
        storage_mode=storage_mode,
        redact_pii=redact_pii,
        passphrase=passphrase,
    )
    return result

@app.get("/api/vault/records", response_model=List[VaultRecord])
def list_vault_documents():
    """Lists metadata of encrypted documents stored in the AES-256-GCM vault."""
    return security_manager.list_vault_records()

@app.post("/api/vault/verify-integrity/{vault_id}")
async def verify_vault_integrity(vault_id: str, file: UploadFile = File(...)):
    """Checks a re-uploaded file against its stored SHA-256 fingerprint to detect tampering."""
    contents = await file.read()
    try:
        return security_manager.verify_integrity(vault_id, contents)
    except DocumentSecurityError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

@app.post("/api/vault/decrypt/{vault_id}")
async def decrypt_vault_document(vault_id: str, passphrase: Optional[str] = Form(None)):
    """Decrypts an encrypted vault document after verifying SHA-256 integrity."""
    try:
        plaintext, filename = security_manager.retrieve_decrypted_document(vault_id, passphrase=passphrase)
    except DocumentSecurityError as exc:
        raise HTTPException(status_code=403, detail=str(exc))

    return Response(
        content=plaintext,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

@app.delete("/api/vault/shred/{vault_id}")
def shred_vault_document(vault_id: str):
    """Securely overwrites and deletes an encrypted document from the vault."""
    shredded = security_manager.shred_document(vault_id)
    if not shredded:
        raise HTTPException(status_code=404, detail=f"Vault record '{vault_id}' not found.")
    return {"status": "shredded", "vault_id": vault_id}
