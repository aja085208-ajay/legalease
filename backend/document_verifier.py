import re
import io
from pathlib import Path
from typing import List, Dict, Any, Tuple, Optional
import json
from pypdf import PdfReader
from docx import Document

from .models import (
    DocumentVerificationResult,
    ExtractedEntity,
    AssociatedPermitEligibility,
    PortalComplianceAudit,
    PortalChecklistItem
)

DATA_PATH = Path(__file__).parent.parent / "data" / "permits.json"

class DocumentVerifierEngine:
    def __init__(self, data_path: Path = DATA_PATH):
        self.data_path = data_path
        with open(data_path, "r", encoding="utf-8") as f:
            self.permits = json.load(f)

    def extract_text_from_bytes(self, file_bytes: bytes, filename: str) -> str:
        """Extracts text content from PDF, DOCX, or TXT binary buffers."""
        fname = filename.lower()
        text = ""

        try:
            if fname.endswith(".pdf"):
                reader = PdfReader(io.BytesIO(file_bytes))
                for page in reader.pages:
                    page_text = page.extract_text()
                    if page_text:
                        text += page_text + "\n"
            elif fname.endswith(".docx"):
                doc = Document(io.BytesIO(file_bytes))
                for p in doc.paragraphs:
                    text += p.text + "\n"
                for table in doc.tables:
                    for row in table.rows:
                        text += " | ".join(cell.text.strip() for cell in row.cells) + "\n"
            else:
                text = file_bytes.decode("utf-8", errors="ignore")
        except Exception:
            return ""

        return text.strip()

    def audit_for_target_portal(
        self,
        doc_type: str,
        extracted_entities: List[ExtractedEntity],
        compliance_flags: List[str],
        target_permit_id: str
    ) -> Optional[PortalComplianceAudit]:
        """Performs a deep compliance and eligibility audit strictly for a selected government portal."""
        permit = next((p for p in self.permits if p["id"] == target_permit_id), None)
        if not permit:
            return None

        portal_name = permit["name"]
        portal_url = permit["official_portal"]
        sla = permit.get("sakala_sla_days", 14)
        authority = permit["issuing_authority"]
        act = permit["statutory_act"]
        fees = permit.get("fee_structure", "Standard Government Tariff")
        steps = permit.get("application_steps", [])
        rules = permit.get("eligibility_rules", {}).get("conditions", [])

        is_accepted = False
        acceptance_role = ""
        matched_req_index = -1
        checklist_audit: List[PortalChecklistItem] = []

        req_docs = permit.get("required_documents", [])

        # Mapping table: target_permit_id -> list of (doc_keywords, req_index, acceptance_role)
        portal_rules_map = {
            "bbmp_trade_license": [
                (["Property Tax", "SAS PID"], 0, "Fulfills Prerequisite #1: Mandatory Proof of Premises & BBMP SAS Property Identification"),
                (["Lease Agreement", "Rental"], 1, "Fulfills Prerequisite #2: Possession Proof (Rent / Lease Deed)"),
                (["PAN"], 3, "Fulfills Prerequisite #4: Identity Verification (PAN)"),
                (["FSSAI"], 5, "Fulfills Prerequisite #6: Mandatory Food Safety Clearance (FSSAI)"),
            ],
            "karnataka_shops_act": [
                (["PAN"], 0, "Fulfills Requirement #1: Identity Credential (PAN Card of Proprietor/Partner)"),
                (["GST"], 1, "Fulfills Requirement #2: Business Registration / GST Certificate"),
                (["Lease Agreement", "Rental", "Property Tax", "Electricity"], 2, "Fulfills Requirement #3: Commercial Establishment Address Proof"),
            ],
            "fssai_food_license": [
                (["PAN"], 0, "Fulfills Requirement #1: Identity & Address of Food Business Operator (FBO)"),
                (["Lease Agreement", "Rental", "Property Tax", "Electricity"], 1, "Fulfills Requirement #2: Proof of Premises Possession"),
                (["FSSAI"], -2, "Verified Existing FSSAI Food Safety License / Registration Certificate"),
            ],
            "gst_registration": [
                (["PAN"], 0, "Fulfills Requirement #1: Legal Entity PAN Baseline (Mandatory)"),
                (["Lease Agreement", "Rental", "Property Tax", "Electricity"], 3, "Fulfills Requirement #4: Principal Place of Business Proof"),
                (["GST"], -2, "Verified Active GSTIN Registration Certificate (Form GST REG-06)"),
            ],
            "kswift_industry_clearance": [
                (["Lease Agreement", "Rental", "Property Tax"], 1, "Fulfills Requirement #2: Factory Land / Allotment Possession Deed"),
                (["GST"], 5, "Fulfills Requirement #6: Incorporation / Tax Registration Credential"),
            ],
            "kspcb_pollution_clearance": [
                (["Lease Agreement", "Rental", "Property Tax"], 0, "Fulfills Requirement #1: Factory Site Boundary & Possession Verification"),
            ],
            "karnataka_fire_noc": [
                (["Property Tax", "Lease Agreement", "Rental"], 2, "Fulfills Requirement #3: Building Sanction & Premises Verification"),
            ],
        }

        for keywords, req_idx, role in portal_rules_map.get(target_permit_id, []):
            if any(kw in doc_type for kw in keywords):
                is_accepted = True
                acceptance_role = role
                matched_req_index = req_idx
                break

        # Build checklist audit
        satisfied_count = 0
        if matched_req_index == -2:
            for req in req_docs:
                checklist_audit.append(PortalChecklistItem(
                    document_name=req,
                    status="SATISFIED",
                    notes=f"Covered by issued '{doc_type}'."
                ))
            satisfied_count = len(req_docs)
        else:
            for idx, req in enumerate(req_docs):
                if idx == matched_req_index:
                    checklist_audit.append(PortalChecklistItem(
                        document_name=req,
                        status="SATISFIED",
                        notes=f"VERIFIED from uploaded '{doc_type}'."
                    ))
                    satisfied_count += 1
                else:
                    checklist_audit.append(PortalChecklistItem(
                        document_name=req,
                        status="MISSING",
                        notes="Pending applicant upload."
                    ))

        readiness = int((satisfied_count / len(req_docs)) * 100) if req_docs else 0

        # Eligibility verdict for this specific portal
        has_critical_flag = any("CRITICAL" in f for f in compliance_flags)
        if not is_accepted:
            verdict = "DOCUMENT_NOT_APPLICABLE_FOR_THIS_PORTAL"
            acceptance_role = f"Uploaded document ({doc_type}) is not recognized as a required credential for the {portal_name} portal."
        elif has_critical_flag:
            verdict = "ACTION_REQUIRED_COMPLIANCE_HOLD"
        elif readiness == 100:
            verdict = "100%_READY_TO_APPLY"
        else:
            verdict = f"PARTIALLY_READY ({satisfied_count} of {len(req_docs)} Requirements Satisfied)"

        return PortalComplianceAudit(
            target_permit_id=target_permit_id,
            target_permit_name=portal_name,
            issuing_authority=authority,
            statutory_act=act,
            official_portal=portal_url,
            sakala_sla_days=sla,
            fee_structure=fees,
            is_document_accepted=is_accepted,
            acceptance_role=acceptance_role,
            portal_readiness_percentage=readiness,
            checklist_audit=checklist_audit,
            portal_eligibility_verdict=verdict,
            portal_specific_rules=rules,
            portal_application_steps=steps
        )

    def analyze_document(
        self,
        text: str,
        filename: str,
        target_permit_id: Optional[str] = None
    ) -> DocumentVerificationResult:
        """Classifies document type, extracts entities, flags compliance issues, and maps eligibility."""
        t_lower = text.lower()
        extracted_entities: List[ExtractedEntity] = []
        compliance_flags: List[str] = []
        associated_permits: List[AssociatedPermitEligibility] = []

        doc_type = "Unknown Document"
        confidence = 0.4
        verification_status = "INVALID_OR_UNKNOWN"
        summary = ""

        # ---------------- 1. BBMP Property Tax Paid Receipt / SAS PID ----------------
        if any(k in t_lower for k in ["bbmp", "bruhat bengaluru mahanagara palike", "sas pid", "property tax receipt", "e-aasthi", "katha extract"]):
            doc_type = "BBMP Property Tax Paid Receipt / SAS PID"
            confidence = 0.95
            
            # Extract SAS PID
            pid_match = re.search(r'(?:sas\s*pid|property\s*id|pid(?:\s*no)?)\s*[:=\-]?\s*([0-9A-Za-z]{2,5}[-\s]?[0-9A-Za-z]{2,6}[-\s]?[0-9A-Za-z]{2,8}|[0-9A-Za-z]{6,16})', t_lower)
            if pid_match:
                extracted_entities.append(ExtractedEntity(field_name="Property ID (PID)", value=pid_match.group(1).upper().replace(" ", "-"), status="VALID"))
            else:
                compliance_flags.append("Missing or unreadable BBMP Property Identification (PID) Number.")
                extracted_entities.append(ExtractedEntity(field_name="Property ID (PID)", value="Not Found", status="WARNING"))

            # Extract Assessment Year
            year_match = re.search(r'(202[0-9][\-/](?:20)?[0-9]{2})', text)
            if year_match:
                ay = year_match.group(1)
                extracted_entities.append(ExtractedEntity(field_name="Assessment Year", value=ay, status="VALID"))
                if not any(y in ay for y in ["2024-25", "2025-26", "2026-27", "2025-2026", "2026-2027"]):
                    compliance_flags.append(f"Property tax year {ay} appears outdated. BBMP Trade License requires receipt from current financial year (2025-26 / 2026-27).")
            else:
                extracted_entities.append(ExtractedEntity(field_name="Assessment Year", value="Unspecified", status="WARNING"))

            # Check Ward / Zone
            ward_match = re.search(r'(?:ward(?:\s*no|\s*name)?)\s*[:=\-]?\s*([^\n\r,;]{2,40})', text, re.IGNORECASE)
            if ward_match:
                extracted_entities.append(ExtractedEntity(field_name="Ward Details", value=ward_match.group(1).strip(), status="VALID"))

            # Check payment status
            if "paid" in t_lower or "success" in t_lower or "challan" in t_lower:
                extracted_entities.append(ExtractedEntity(field_name="Payment Status", value="PAID", status="VALID"))
            else:
                compliance_flags.append("Payment confirmation status not explicitly verified in receipt.")

            verification_status = "VERIFIED_VALID" if not compliance_flags else "VERIFIED_WITH_WARNINGS"
            summary = "Verified as an official BBMP Property Tax / SAS PID record for Bengaluru premises."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="bbmp_trade_license",
                permit_name="BBMP Trade License",
                official_portal="https://bbmptnl.karnataka.gov.in/",
                sakala_sla_days=14,
                statutory_role="Mandatory Proof of Premises & Tax Regularity",
                satisfied_document="BBMP Property Tax Paid Receipt (SAS PID Verified)",
                remaining_documents_needed=[
                    "Registered Commercial Lease Agreement or Owner Consent NOC",
                    "Aadhaar & PAN Card of Applicant",
                    "FSSAI License (if dealing with food/beverage)",
                    "Building Layout Plan / Route Map"
                ],
                eligibility_verdict="HIGHLY_ELIGIBLE (Prerequisite Met)",
                instructions="You can now register your trade on the BBMP TNL portal using the verified Property ID (PID)."
            ))
            associated_permits.append(AssociatedPermitEligibility(
                permit_id="karnataka_shops_act",
                permit_name="Karnataka Shops & Establishments Registration (e-Karmika)",
                official_portal="https://ekarmika.karnataka.gov.in/",
                sakala_sla_days=15,
                statutory_role="Verified Premises Address Documentation",
                satisfied_document="Property Tax Receipt for Establishment Address",
                remaining_documents_needed=[
                    "PAN & Aadhaar of Proprietor/Partners",
                    "List of Employees with designations",
                    "Rent Deed (if rented)"
                ],
                eligibility_verdict="ELIGIBLE",
                instructions="Use this address proof when submitting Form A on Seva Sindhu / e-Karmika."
            ))

        # ---------------- 2. Rental / Lease Agreement ----------------
        elif any(k in t_lower for k in ["rental agreement", "lease agreement", "lease deed", "tenancy agreement", "lessor", "lessee", "premises described"]):
            doc_type = "Rental / Commercial Lease Agreement"
            confidence = 0.90
            
            # Detect Landlord / Tenant (do not cross newlines)
            lessor_match = re.search(r'(?:lessor|landlord|owner)\s*[:=\-]?\s*([^\n\r,;]{3,35})', text, re.IGNORECASE)
            lessee_match = re.search(r'(?:lessee|tenant)\s*[:=\-]?\s*([^\n\r,;]{3,35})', text, re.IGNORECASE)
            
            if lessor_match:
                extracted_entities.append(ExtractedEntity(field_name="Lessor (Owner)", value=lessor_match.group(1).strip(), status="VALID"))
            if lessee_match:
                extracted_entities.append(ExtractedEntity(field_name="Lessee (Applicant)", value=lessee_match.group(1).strip(), status="VALID"))

            # Detect Usage Clause (Commercial vs Residential)
            is_residential_clause = (
                "residential" in t_lower and (
                    "no commercial" in t_lower 
                    or "not commercial" in t_lower 
                    or "exclusively" in t_lower 
                    or "residential purposes only" in t_lower
                    or "commercial" not in t_lower
                )
            )

            if is_residential_clause:
                compliance_flags.append("CRITICAL: Agreement specifies 'Residential' occupancy only. Commercial operation in Bengaluru requires an explicit Commercial Usage clause or Owner NOC conforming to BBMP RMP-2015 zoning rules.")
                extracted_entities.append(ExtractedEntity(field_name="Permitted Usage", value="Residential Only (Risk Flag)", status="WARNING"))
            elif "commercial" in t_lower or "office" in t_lower or "shop" in t_lower:
                extracted_entities.append(ExtractedEntity(field_name="Permitted Usage", value="Commercial / Business (Approved)", status="VALID"))
            else:
                extracted_entities.append(ExtractedEntity(field_name="Permitted Usage", value="Unspecified", status="WARNING"))

            # Term / Period
            period_match = re.search(r'(\d{1,2})\s*(?:months|years)', t_lower)
            if period_match:
                extracted_entities.append(ExtractedEntity(field_name="Lease Tenure", value=f"{period_match.group(0)}", status="VALID"))

            verification_status = "VERIFIED_VALID" if not compliance_flags else "VERIFIED_WITH_WARNINGS"
            summary = "Verified as a Tenancy / Lease Contract for physical premises in Karnataka."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="karnataka_shops_act",
                permit_name="Karnataka Shops & Establishments (Form C)",
                official_portal="https://ekarmika.karnataka.gov.in/",
                sakala_sla_days=15,
                statutory_role="Primary Proof of Legal Possession of Premises",
                satisfied_document="Registered Tenancy Agreement",
                remaining_documents_needed=[
                    "Electricity / BESCOM Bill copy",
                    "PAN Card of Business / Proprietor",
                    "Aadhaar Card of Applicant",
                    "Employee roll details"
                ],
                eligibility_verdict="ELIGIBLE",
                instructions="Attach this lease agreement as the principal place of business proof on e-Karmika / Seva Sindhu."
            ))
            associated_permits.append(AssociatedPermitEligibility(
                permit_id="gst_registration",
                permit_name="GST Registration (Form GST REG-01)",
                official_portal="https://www.gst.gov.in/",
                sakala_sla_days=7,
                statutory_role="Principal Place of Business Document",
                satisfied_document="Rental / Lease Deed with Landlord details",
                remaining_documents_needed=[
                    "Electricity bill of the premises",
                    "Owner Consent / NOC letter",
                    "Bank Account Proof (Cancelled cheque)",
                    "Aadhaar & PAN"
                ],
                eligibility_verdict="ELIGIBLE",
                instructions="Upload in Part B of GST registration under 'Consent/Rented Premises'."
            ))

        # ---------------- 3. GST Registration Certificate (GST REG-06) ----------------
        elif any(k in t_lower for k in ["goods and services tax", "registration certificate", "gstin", "form gst reg-06"]) or re.search(r'\b[0-9]{2}[a-z]{5}[0-9]{4}[a-z][1-9a-z]z[0-9a-z]\b', t_lower):
            doc_type = "GST Registration Certificate (Form GST REG-06)"
            confidence = 0.98

            gstin_match = re.search(r'\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b', text)
            if gstin_match:
                gstin = gstin_match.group(1)
                state_code = gstin[:2]
                state_name = "Karnataka" if state_code == "29" else f"State Code {state_code}"
                extracted_entities.append(ExtractedEntity(field_name="GSTIN", value=gstin, status="VALID"))
                extracted_entities.append(ExtractedEntity(field_name="Registered State", value=state_name, status="VALID"))
                if state_code != "29":
                    compliance_flags.append(f"GSTIN is registered in state code {state_code} (non-Karnataka). Operating in Karnataka may require registering an additional place of business.")
            else:
                compliance_flags.append("Could not extract a valid 15-character GSTIN.")

            verification_status = "VERIFIED_VALID" if not compliance_flags else "VERIFIED_WITH_WARNINGS"
            summary = "Verified GSTIN Registration Certificate under CGST & State GST Acts."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="kswift_industry_clearance",
                permit_name="K-Swift Single Window Clearances",
                official_portal="https://kswift.karnataka.gov.in/",
                sakala_sla_days=30,
                statutory_role="Incorporated Enterprise Tax Credential",
                satisfied_document="Valid GSTIN Certificate",
                remaining_documents_needed=["Detailed Project Report (DPR)", "Pollution Consent plan", "Factory Layout"],
                eligibility_verdict="ELIGIBLE",
                instructions="Use verified GSTIN to log in and file Combined Application Form (CAF)."
            ))

        # ---------------- 4. FSSAI License / Registration ----------------
        elif any(k in t_lower for k in ["fssai", "food safety and standards authority of india", "foscos", "food license", "schedule 4"]):
            doc_type = "FSSAI Food License / Registration Certificate"
            confidence = 0.98

            fssai_match = re.search(r'(?:registration\s*no|license\s*no|fssai\s*no)?\s*[:=\-]?\s*([12][0-9]{13})', t_lower)
            if fssai_match:
                extracted_entities.append(ExtractedEntity(field_name="14-Digit FSSAI Number", value=fssai_match.group(1), status="VALID"))

            verification_status = "VERIFIED_VALID"
            summary = "Verified FSSAI Food Safety Registration/License under FSS Act, 2006."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="bbmp_trade_license",
                permit_name="BBMP Health Trade License (Food Category)",
                official_portal="https://bbmptnl.karnataka.gov.in/",
                sakala_sla_days=14,
                statutory_role="Mandatory Health Prerequisite for Eating Houses / Cafes",
                satisfied_document="FSSAI License / FoSCoS Certificate",
                remaining_documents_needed=["BBMP SAS Property Tax PID", "Commercial Rent Agreement", "Water Potability Report"],
                eligibility_verdict="HIGHLY_ELIGIBLE (Health Prerequisite Satisfied)",
                instructions="Upload FSSAI certificate under the BBMP Food Trade category."
            ))

        # ---------------- 5. PAN Card ----------------
        elif any(k in t_lower for k in ["income tax department", "permanent account number", "pan card"]) or re.search(r'\b[a-z]{5}[0-9]{4}[a-z]\b', t_lower):
            doc_type = "Permanent Account Number (PAN Card)"
            confidence = 0.95

            pan_match = re.search(r'\b([A-Z]{5}[0-9]{4}[A-Z])\b', text)
            if pan_match:
                pan_val = pan_match.group(1)
                entity_char = pan_val[3]
                entity_type_map = {
                    "P": "Individual / Proprietorship",
                    "C": "Company (Private / Public Limited)",
                    "F": "Firm / Partnership / LLP",
                    "T": "Trust",
                    "A": "Association of Persons (AOP)",
                    "H": "Hindu Undivided Family (HUF)"
                }
                pan_entity = entity_type_map.get(entity_char, "Other Entity")

                extracted_entities.append(ExtractedEntity(field_name="PAN Number", value=pan_val, status="VALID"))
                extracted_entities.append(ExtractedEntity(field_name="Legal Entity Type", value=pan_entity, status="VALID"))
                verification_status = "VERIFIED_VALID"
                summary = f"Valid PAN Card detected for {pan_entity}."
            else:
                compliance_flags.append("Could not extract a valid 10-character alphanumeric PAN pattern.")
                verification_status = "VERIFIED_WITH_WARNINGS"
                summary = "PAN Card document detected, but the 10-character PAN number could not be parsed cleanly."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="gst_registration",
                permit_name="GST Registration",
                official_portal="https://www.gst.gov.in/",
                sakala_sla_days=7,
                statutory_role="Mandatory Legal Identity Baseline",
                satisfied_document="PAN Card of Entity/Proprietor",
                remaining_documents_needed=["Aadhaar", "Rent Agreement", "Electricity Bill", "Bank Proof"],
                eligibility_verdict="ELIGIBLE (Identity Verified)",
                instructions="Initiate TRN generation on gst.gov.in with this PAN."
            ))
            associated_permits.append(AssociatedPermitEligibility(
                permit_id="bbmp_trade_license",
                permit_name="BBMP Trade License",
                official_portal="https://bbmptnl.karnataka.gov.in/",
                sakala_sla_days=14,
                statutory_role="Applicant Identity Documentation",
                satisfied_document="PAN Card",
                remaining_documents_needed=["BBMP Property Tax PID Receipt", "Commercial Rent Deed", "Owner NOC"],
                eligibility_verdict="PARTIALLY_ELIGIBLE",
                instructions="Attach PAN to your trade application form."
            ))

        # ---------------- 6. Electricity / BESCOM Bill ----------------
        elif any(k in t_lower for k in ["bescom", "mescom", "hescom", "electricity supply company", "tariff", "consumer id", "rr no"]):
            doc_type = "Karnataka Electricity / BESCOM Utility Bill"
            confidence = 0.90

            if "lt-1" in t_lower or "domestic" in t_lower:
                compliance_flags.append("Tariff is LT-1 (Domestic). Commercial establishments are required to convert to LT-2 (Commercial Tariff) to comply with BBMP & BESCOM rules.")
                extracted_entities.append(ExtractedEntity(field_name="Power Tariff", value="LT-1 (Domestic - Warning)", status="WARNING"))
            elif "lt-2" in t_lower or "commercial" in t_lower:
                extracted_entities.append(ExtractedEntity(field_name="Power Tariff", value="LT-2 (Commercial - Approved)", status="VALID"))
            else:
                extracted_entities.append(ExtractedEntity(field_name="Power Tariff", value="Unspecified Tariff", status="WARNING"))

            verification_status = "VERIFIED_VALID" if not compliance_flags else "VERIFIED_WITH_WARNINGS"
            summary = "Electricity utility bill for Karnataka premises possession proof."

            associated_permits.append(AssociatedPermitEligibility(
                permit_id="karnataka_shops_act",
                permit_name="Karnataka Shops & Establishments Registration",
                official_portal="https://ekarmika.karnataka.gov.in/",
                sakala_sla_days=15,
                statutory_role="Physical Address & Utility Verification",
                satisfied_document="Electricity / BESCOM Bill Copy",
                remaining_documents_needed=["Rent Agreement", "Applicant Aadhaar & PAN"],
                eligibility_verdict="ELIGIBLE",
                instructions="Attach alongside rent agreement on Seva Sindhu."
            ))

        # ---------------- 7. Fallback / Generic Document ----------------
        else:
            doc_type = "Unclassified Administrative Document"
            confidence = 0.50
            verification_status = "INVALID_OR_UNKNOWN"
            compliance_flags.append("Could not match against known Karnataka statutory documents (Property Tax, Rent Agreement, PAN, GSTIN, FSSAI, BESCOM).")
            summary = "Document parsed, but text does not match standard legal permit credentials."

        # Audit for target portal if user picked one
        portal_audit = None
        if target_permit_id:
            portal_audit = self.audit_for_target_portal(
                doc_type=doc_type,
                extracted_entities=extracted_entities,
                compliance_flags=compliance_flags,
                target_permit_id=target_permit_id
            )

        recommended_steps = []
        if portal_audit:
            if portal_audit.is_document_accepted:
                recommended_steps.append(f"Document accepted by {portal_audit.target_permit_name}! Follow the checklist below to complete remaining requirements.")
                recommended_steps.append(f"Once documents are assembled, apply on {portal_audit.official_portal} (Sakala Turnaround: {portal_audit.sakala_sla_days} days).")
            else:
                recommended_steps.append(f"This document is NOT accepted by {portal_audit.target_permit_name}. Please upload the correct required document for this portal.")
        else:
            if verification_status == "VERIFIED_VALID":
                recommended_steps.append(f"Document verified successfully! You can attach it to the {len(associated_permits)} eligible permits listed below.")
            elif verification_status == "VERIFIED_WITH_WARNINGS":
                recommended_steps.append("Address the compliance flags listed above to avoid application rejection.")

        return DocumentVerificationResult(
            filename=filename,
            document_type=doc_type,
            confidence_score=confidence,
            verification_status=verification_status,
            summary=summary,
            extracted_entities=extracted_entities,
            compliance_flags=compliance_flags,
            associated_permits=associated_permits,
            recommended_next_steps=recommended_steps,
            portal_audit=portal_audit
        )
