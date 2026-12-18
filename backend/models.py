from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class UserProfileInput(BaseModel):
    activity_type: str = Field(..., description="E.g., Food & Beverage, Retail, IT / Tech, Manufacturing, Healthcare")
    state: str = Field("Karnataka", description="State of operation")
    city: str = Field("Bengaluru", description="City / District")
    business_structure: str = Field("Proprietorship", description="Proprietorship, Partnership, Private Limited, LLP")
    annual_turnover_inr: float = Field(0.0, description="Annual expected turnover in INR")
    employee_count: int = Field(0, description="Total number of employees")
    premises_type: str = Field("Rented Commercial", description="Rented Commercial, Owned Commercial, Residential")
    floor_area_sqft: float = Field(500.0, description="Built up area in sq.ft.")
    involves_food_handling: bool = Field(False, description="Whether business deals with food preparation/sale")
    is_interstate_trade: bool = Field(False, description="Whether selling to other states or online e-commerce")
    generates_industrial_waste: bool = Field(False, description="Whether manufacturing or generating emissions/effluents")
    building_height_meters: float = Field(3.0, description="Height of premises building in meters")

class PermitEvaluation(BaseModel):
    permit_id: str
    permit_name: str
    kannada_name: Optional[str] = None
    issuing_authority: str
    statutory_act: str
    category: str
    official_portal: str
    sakala_sla_days: Optional[int] = None
    status: str = Field(..., description="'ELIGIBLE_MANDATORY', 'ELIGIBLE_OPTIONAL', 'CONDITIONALLY_REQUIRED', 'NOT_APPLICABLE'")
    reason: str
    required_documents: List[str]
    fee_structure: str
    application_steps: List[str]

class EligibilityAssessmentResponse(BaseModel):
    summary: str
    total_evaluated: int
    mandatory_permits: List[PermitEvaluation]
    conditional_permits: List[PermitEvaluation]
    exempted_permits: List[PermitEvaluation]
    estimated_total_sla_days: int
    recommendations: List[str]

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    chat_history: Optional[List[ChatMessage]] = []
    user_context: Optional[UserProfileInput] = None

class ChatResponse(BaseModel):
    reply: str
    identified_permits: List[str]
    official_links: List[Dict[str, str]]
    next_action_suggestions: List[str]

# Document Verification Schemas
class ExtractedEntity(BaseModel):
    field_name: str
    value: str
    status: str = "VALID" # VALID, WARNING, MISSING

class AssociatedPermitEligibility(BaseModel):
    permit_id: str
    permit_name: str
    official_portal: str
    sakala_sla_days: Optional[int] = 14
    statutory_role: str
    satisfied_document: str
    remaining_documents_needed: List[str]
    eligibility_verdict: str
    instructions: str

class PortalChecklistItem(BaseModel):
    document_name: str
    status: str # "SATISFIED", "MISSING", "CONDITIONAL"
    notes: str

class PortalComplianceAudit(BaseModel):
    target_permit_id: str
    target_permit_name: str
    issuing_authority: str
    statutory_act: str
    official_portal: str
    sakala_sla_days: int
    fee_structure: str
    is_document_accepted: bool
    acceptance_role: str # e.g. "Fulfills Requirement #1: Proof of Premises"
    portal_readiness_percentage: int
    checklist_audit: List[PortalChecklistItem]
    portal_eligibility_verdict: str
    portal_specific_rules: List[str]
    portal_application_steps: List[str]

class SecurityReport(BaseModel):
    security_status: str # "SECURED_VERIFIED", "SECURED_WITH_PII_REDACTED", "REJECTED_UNSAFE_FILE"
    file_signature_valid: bool
    signature_details: str
    sha256_fingerprint: str
    encryption_algorithm: str
    storage_mode: str # "ENCRYPTED_VAULT" or "ZERO_RETENTION_PURGED"
    vault_id: Optional[str] = None
    passphrase_protected: bool = False
    pii_detected_count: int = 0
    pii_types_redacted: List[str] = []
    redacted_preview: str = ""
    security_audit_notes: List[str] = []

class VaultRecord(BaseModel):
    vault_id: str
    filename: str
    document_type: str
    sha256_fingerprint: str
    encryption_algorithm: str
    passphrase_protected: bool
    size_bytes: int
    encrypted_size_bytes: int
    stored_at_utc: str

class DocumentVerificationResult(BaseModel):
    filename: str
    document_type: str
    confidence_score: float
    verification_status: str
    summary: str
    extracted_entities: List[ExtractedEntity]
    compliance_flags: List[str]
    associated_permits: List[AssociatedPermitEligibility]
    recommended_next_steps: List[str]
    portal_audit: Optional[PortalComplianceAudit] = None
    security_report: Optional[SecurityReport] = None
