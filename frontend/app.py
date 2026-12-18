import sys
from pathlib import Path
import streamlit as st

PROJECT_ROOT = Path(__file__).parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.models import UserProfileInput, ChatRequest
from backend.rules_engine import EligibilityRulesEngine
from backend.nlp_engine import NLPEngine
from backend.document_verifier import DocumentVerifierEngine
from backend.security import DocumentSecurityManager

st.set_page_config(
    page_title="LegalEase | Dual-Interface AI Chatbot & Secure Document Verifier",
    page_icon="⚖️",
    layout="wide",
    initial_sidebar_state="expanded"
)

st.markdown("""
<style>
    .main-header { font-size: 2.1rem; font-weight: 800; color: #1E3A8A; margin-bottom: 0.2rem; }
    .sub-header { font-size: 1.0rem; color: #4B5563; margin-bottom: 1.2rem; }
    .badge-valid { background-color: #D1FAE5; color: #065F46; padding: 6px 14px; border-radius: 9999px; font-weight: 700; font-size: 0.85rem; display: inline-block; }
    .badge-warning { background-color: #FEF3C7; color: #92400E; padding: 6px 14px; border-radius: 9999px; font-weight: 700; font-size: 0.85rem; display: inline-block; }
    .badge-invalid { background-color: #FEE2E2; color: #991B1B; padding: 6px 14px; border-radius: 9999px; font-weight: 700; font-size: 0.85rem; display: inline-block; }
    .portal-banner { background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%); color: white; padding: 18px; border-radius: 12px; margin-bottom: 16px; }
    .permit-card { border: 1px solid #E5E7EB; border-radius: 10px; padding: 16px; margin-bottom: 12px; background-color: #FFFFFF; }
    .sla-pill { background-color: #EFF6FF; color: #1D4ED8; padding: 3px 8px; border-radius: 6px; font-size: 0.85rem; font-weight: 600; }
</style>
""", unsafe_allow_html=True)

DATA_PATH = PROJECT_ROOT / "data" / "permits.json"
VAULT_DIR = PROJECT_ROOT / "vault"


@st.cache_resource
def get_engines():
    return (
        EligibilityRulesEngine(DATA_PATH),
        NLPEngine(DATA_PATH),
        DocumentVerifierEngine(DATA_PATH),
        DocumentSecurityManager(VAULT_DIR),
    )


rules_engine, nlp_engine, doc_verifier, security_manager = get_engines()

with st.sidebar:
    st.markdown("## ⚖️ **LegalEase**")
    st.markdown("*Dual-Interface AI Legal Permit & Secure Document System*")
    st.divider()
    st.markdown("### 🎓 Dr. AIT Mini Project")
    st.markdown("**Institution:** Dr. Ambedkar Institute of Technology, Bengaluru")
    st.markdown("**Dept:** Information Science & Engineering")
    st.markdown("**Guide:** Dr. Neetha Natesh")
    st.markdown("- Ajay H S `[1DA24IS003]`")
    st.markdown("- Aryanand Kumar Gupta `[1DA24IS011]`")
    st.markdown("- Bhuvanesh M V `[1DA24IS018]`")
    st.divider()
    st.success("🔐 AES-256-GCM Vault & SHA-256 Integrity Active")

st.markdown('<div class="main-header">⚖️ LegalEase : AI Chatbot & Secure Document Verification</div>', unsafe_allow_html=True)
st.markdown('<div class="sub-header">Interface 1: Conversational AI & Eligibility Check | Interface 2: Secure Document Vault, Verification & Portal Criteria</div>', unsafe_allow_html=True)

tab_chat, tab_doc, tab_portals = st.tabs([
    "💬 Interface 1: AI Legal Chatbot & Eligibility",
    "🔐 Interface 2: Secure Document Verification & Eligibility",
    "🏛️ Portals Directory & Research"
])

# ==================== INTERFACE 1: AI CHATBOT + ELIGIBILITY ====================
with tab_chat:
    col_chat, col_calc = st.columns([3, 2])

    with col_chat:
        st.markdown("### 🤖 AI Legal Eligibility Chatbot")
        st.caption("Ask about permits, eligibility criteria, Sakala turnaround timelines, or zoning rules.")

        c1, c2, c3 = st.columns(3)
        preset_query = None
        if c1.button("🍽️ Cafe in Bengaluru"):
            preset_query = "What permits do I need to open a cafe in Bengaluru with 25 lakh turnover?"
        if c2.button("💻 IT Startup (8 staff)"):
            preset_query = "What registrations are required for an IT consulting firm with 8 employees?"
        if c3.button("🏭 Manufacturing Unit"):
            preset_query = "What clearances are needed for a manufacturing unit in Karnataka?"

        if "chat_messages" not in st.session_state:
            st.session_state.chat_messages = [
                {"role": "assistant", "content": "Hello! I am **LegalEase AI**. Describe your activity, city, turnover, and premises type, and I will tell you the applicable permits, eligibility criteria, and official portals."}
            ]

        for msg in st.session_state.chat_messages:
            with st.chat_message(msg["role"]):
                st.markdown(msg["content"])

        user_query = st.chat_input("Ask e.g., Do I need FSSAI for a cloud kitchen under ₹12 Lakhs?")
        if preset_query:
            user_query = preset_query

        if user_query:
            st.session_state.chat_messages.append({"role": "user", "content": user_query})
            with st.chat_message("user"):
                st.markdown(user_query)

            chat_resp = nlp_engine.generate_chat_response(ChatRequest(message=user_query))
            with st.chat_message("assistant"):
                st.markdown(chat_resp.reply)
                if chat_resp.official_links:
                    for item in chat_resp.official_links:
                        st.link_button(f"🌐 {item['name']}", item["url"])
            st.session_state.chat_messages.append({"role": "assistant", "content": chat_resp.reply})

    with col_calc:
        st.markdown("### ⚙️ Quick Eligibility Criteria Check")
        with st.form("quick_eligibility_form"):
            activity = st.selectbox("Activity / Sector", [
                "Food & Beverage", "Retail", "IT / Tech", "Manufacturing", "Healthcare", "Services"
            ])
            city = st.selectbox("City", ["Bengaluru", "Mysuru", "Hubballi-Dharwad", "Mangaluru"])
            structure = st.selectbox("Structure", ["Proprietorship", "Partnership", "Private Limited", "LLP"])
            premises = st.selectbox("Premises", ["Rented Commercial", "Owned Commercial", "Residential"])
            turnover = st.number_input("Annual Turnover (INR ₹)", min_value=0, value=2500000, step=100000)
            employees = st.number_input("Employees", min_value=0, value=5, step=1)
            area = st.number_input("Area (Sq.Ft)", min_value=50, value=800, step=50)
            height = st.number_input("Building Height (m)", min_value=1.0, value=6.0, step=1.0)
            is_food = st.checkbox("Handles Food", value=(activity == "Food & Beverage"))
            is_interstate = st.checkbox("Interstate / E-Commerce", value=False)
            is_industrial = st.checkbox("Industrial Waste / Emissions", value=(activity == "Manufacturing"))
            submitted = st.form_submit_button("🔍 Evaluate Eligibility Criteria", use_container_width=True)

        if submitted:
            res = rules_engine.evaluate(UserProfileInput(
                activity_type=activity,
                state="Karnataka",
                city=city,
                business_structure=structure,
                annual_turnover_inr=float(turnover),
                employee_count=int(employees),
                premises_type=premises,
                floor_area_sqft=float(area),
                involves_food_handling=is_food,
                is_interstate_trade=is_interstate,
                generates_industrial_waste=is_industrial,
                building_height_meters=float(height),
            ))
            st.success(res.summary)
            for p in res.mandatory_permits:
                with st.expander(f"🔴 {p.permit_name} (SLA: {p.sakala_sla_days}d)", expanded=True):
                    st.write(f"**Criteria/Reason:** {p.reason}")
                    st.write("**Required Documents:** " + ", ".join(p.required_documents))
                    st.link_button("Apply Online ↗", p.official_portal)

# ==================== INTERFACE 2: SECURE DOC VERIFICATION & ELIGIBILITY ====================
with tab_doc:
    st.markdown("### 🔐 Secure Document Upload, Verification & Portal Eligibility Audit")
    st.caption("Validates file headers, encrypts with AES-256-GCM, computes SHA-256 integrity hash, masks PII, and audits permit eligibility.")

    portal_options = {
        "auto": "🔍 Auto-Detect Across All Government Portals",
        "bbmp_trade_license": "🏢 BBMP Trade License Portal (bbmptnl.karnataka.gov.in)",
        "karnataka_shops_act": "📜 Karnataka Shops & Establishments - e-Karmika",
        "fssai_food_license": "🍽️ FSSAI Food Safety FoSCoS Portal",
        "kswift_industry_clearance": "🏭 K-Swift Single Window Clearances",
        "gst_registration": "💰 GST Registration Portal (gst.gov.in)",
        "kspcb_pollution_clearance": "🌿 KSPCB Pollution Clearance Portal",
        "karnataka_fire_noc": "🚒 Karnataka Fire & Emergency Services NOC",
    }

    s1, s2, s3 = st.columns(3)
    with s1:
        selected_portal_key = st.selectbox("🎯 Target Portal:", list(portal_options.keys()), format_func=lambda k: portal_options[k])
    with s2:
        storage_mode = st.selectbox(
            "🔐 Document Security Mode:",
            ["encrypted_vault", "zero_retention"],
            format_func=lambda m: "AES-256-GCM Encrypted Vault" if m == "encrypted_vault" else "Zero-Retention (Memory-Only Purge)"
        )
    with s3:
        passphrase = st.text_input("🔑 Optional Passphrase Lock", type="password", placeholder="Optional PBKDF2 lock")
        redact_pii = st.checkbox("🛡️ Auto-Mask PII (Aadhaar/PAN/Mobile)", value=True)

    col_u1, col_u2 = st.columns([2, 1])
    with col_u1:
        uploaded_file = st.file_uploader("Upload Legal Document (PDF, DOCX, TXT)", type=["pdf", "docx", "txt"])
    with col_u2:
        sample_choice = st.selectbox("Or load a sample document:", [
            "-- Select a sample --",
            "BBMP Property Tax Receipt (SAS PID 2025-26)",
            "Commercial Rental Agreement (Bengaluru)",
            "Residential Rental Agreement (Zoning Issue Flag)",
            "Proprietorship PAN Card (PII Masking Demo)",
        ])

    file_bytes = None
    filename = ""
    if uploaded_file is not None:
        file_bytes = uploaded_file.read()
        filename = security_manager.sanitize_filename(uploaded_file.name)
    elif sample_choice != "-- Select a sample --":
        filename = f"{sample_choice.lower().replace(' ', '_')}.txt"
        samples = {
            "BBMP": "BRUHAT BENGALURU MAHANAGARA PALIKE (BBMP)\nSAS PROPERTY TAX RECEIPT\nAssessment Year: 2025-26\nPayment Status: PAID\nSAS PID No: 084-W0124-19284\nWard No: 150 Bellandur\nContact Mobile: 9845012345",
            "Commercial": "COMMERCIAL LEASE AGREEMENT\nLessor: Sri Ramesh Chandran\nLessee: Ajay Kumar\nPermitted Usage: Strictly for Commercial Trade and Office purposes.\nLease Tenure: 36 Months.",
            "Residential": "RESIDENTIAL TENANCY AGREEMENT\nLessor: Smt. Sunita Rao\nLessee: Vikram Sharma\nPermitted Usage: Exclusively for Residential purposes only. No commercial trade permitted.\nLease Period: 11 Months.",
            "PAN": "INCOME TAX DEPARTMENT - GOVT. OF INDIA\nPERMANENT ACCOUNT NUMBER (PAN CARD)\nPAN No: ABCPA1234D\nAadhaar Linked: 4512 8890 1234\nMobile: +91-9880112233\nEmail: aryanand.gupta@example.com",
        }
        key_match = next(k for k in samples if k in sample_choice)
        file_bytes = samples[key_match].encode("utf-8")

    if file_bytes is not None:
        is_valid, reason = security_manager.validate_file(file_bytes, filename)
        if not is_valid:
            st.error(f"🚫 Security Gate Blocked File: {reason}")
        else:
            raw_text = doc_verifier.extract_text_from_bytes(file_bytes, filename)
            if not raw_text:
                st.error("Could not extract readable text from the uploaded document.")
            else:
                target_pid = None if selected_portal_key == "auto" else selected_portal_key
                res = doc_verifier.analyze_document(raw_text, filename, target_permit_id=target_pid)
                sec = security_manager.process_and_secure(
                    file_bytes=file_bytes,
                    filename=filename,
                    extracted_text=raw_text,
                    doc_type=res.document_type,
                    storage_mode=storage_mode,
                    redact_pii=redact_pii,
                    passphrase=passphrase or None,
                )

                st.markdown("#### 🛡️ Document Security & Integrity Certificate")
                sm1, sm2, sm3, sm4 = st.columns(4)
                sm1.metric("Security Status", sec.security_status)
                sm2.metric("Encryption", "AES-256-GCM")
                sm3.metric("PII Masked", f"{sec.pii_detected_count} field(s)")
                sm4.metric("Vault ID", sec.vault_id or "Zero-Retention")
                st.code(f"SHA-256: {sec.sha256_fingerprint}\nMode: {sec.storage_mode} | {sec.signature_details}", language="text")

                with st.expander("👁️ View PII-Redacted Document Preview"):
                    st.text(sec.redacted_preview)

                if res.portal_audit:
                    audit = res.portal_audit
                    st.markdown(f'<div class="portal-banner"><h3>🏛️ {audit.target_permit_name}</h3><p>{audit.issuing_authority} | Sakala SLA: {audit.sakala_sla_days} Days</p></div>', unsafe_allow_html=True)
                    if audit.is_document_accepted:
                        st.success(f"✅ {audit.acceptance_role} | Verdict: {audit.portal_eligibility_verdict}")
                    else:
                        st.error(f"❌ {audit.acceptance_role}")
                    st.progress(audit.portal_readiness_percentage / 100)
                    for item in audit.checklist_audit:
                        icon = "✅" if item.status == "SATISFIED" else "⬜"
                        st.write(f"{icon} **{item.document_name}** — {item.notes}")
                    st.link_button(f"🌐 Apply on {audit.target_permit_name}", audit.official_portal)
                else:
                    st.info(f"📄 **{res.document_type}** ({res.verification_status}) — {res.summary}")
                    for flag in res.compliance_flags:
                        st.warning(f"⚠️ {flag}")
                    for p in res.associated_permits:
                        with st.expander(f"🏛️ {p.permit_name} — {p.eligibility_verdict}", expanded=True):
                            st.write(f"**Satisfies:** {p.satisfied_document}")
                            st.write("**Remaining Required Documents:** " + ", ".join(p.remaining_documents_needed))
                            st.link_button("Apply Online ↗", p.official_portal)

    st.divider()
    st.markdown("#### 🔒 Encrypted Vault Records (AES-256-GCM)")
    vault_records = security_manager.list_vault_records()
    if not vault_records:
        st.caption("No documents stored in vault yet.")
    else:
        for rec in vault_records[:10]:
            vc1, vc2, vc3 = st.columns([3, 2, 1])
            vc1.write(f"**{rec['vault_id']}** — `{rec['filename']}` ({rec['document_type']})")
            vc2.caption(f"SHA-256: `{rec['sha256_fingerprint'][:16]}...`")
            if vc3.button("🔥 Shred", key=f"shred_{rec['vault_id']}"):
                security_manager.shred_document(rec["vault_id"])
                st.rerun()

# ==================== PORTALS DIRECTORY & RESEARCH ====================
with tab_portals:
    st.markdown("### 🏛️ Verified Government Portals Directory (Karnataka & Central)")
    for p in rules_engine.permits:
        st.markdown(f"""
        <div class="permit-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>{p['name']}</strong>
                <span class="sla-pill">Sakala SLA: {p.get('sakala_sla_days', 'N/A')} Days</span>
            </div>
            <p style="margin:6px 0;color:#4B5563;">{p['description']}</p>
            <a href="{p['official_portal']}" target="_blank">Visit Official Portal ↗</a>
        </div>
        """, unsafe_allow_html=True)
