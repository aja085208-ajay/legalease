import json
from pathlib import Path
from typing import List, Dict, Any
from .models import UserProfileInput, PermitEvaluation, EligibilityAssessmentResponse

DATA_PATH = Path(__file__).parent.parent / "data" / "permits.json"

class EligibilityRulesEngine:
    def __init__(self, data_path: Path = DATA_PATH):
        self.data_path = data_path
        self.permits = self._load_permits()

    def _load_permits(self) -> List[Dict[str, Any]]:
        if not self.data_path.exists():
            return []
        with open(self.data_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def evaluate(self, profile: UserProfileInput) -> EligibilityAssessmentResponse:
        mandatory: List[PermitEvaluation] = []
        conditional: List[PermitEvaluation] = []
        exempted: List[PermitEvaluation] = []
        max_sla = 0

        for p in self.permits:
            pid = p["id"]
            name = p["name"]
            kannada = p.get("kannada_name", "")
            authority = p["issuing_authority"]
            act = p["statutory_act"]
            category = p["category"]
            portal = p["official_portal"]
            sla = p.get("sakala_sla_days", 14)
            docs = p.get("required_documents", [])
            fees = p.get("fee_structure", "Standard Government Tariff")
            steps = p.get("application_steps", [])

            status = "NOT_APPLICABLE"
            reason = ""

            # 1. BBMP Trade License
            if pid == "bbmp_trade_license":
                if profile.state == "Karnataka" and profile.city.lower() in ["bengaluru", "bangalore"]:
                    if profile.activity_type in ["Retail", "Food & Beverage", "Healthcare", "Services", "Manufacturing", "Wholesale", "Hospitality"]:
                        if profile.premises_type == "Residential":
                            status = "CONDITIONALLY_REQUIRED"
                            reason = "Permitted only on designated commercial/mixed-use roads (min. 40ft width) under BBMP RMP-2015 zoning rules; requires residential zone NOC."
                        else:
                            status = "ELIGIBLE_MANDATORY"
                            reason = "Mandatory for commercial operations within BBMP jurisdiction under BBMP Act 2020."
                    elif profile.activity_type == "IT / Tech":
                        status = "CONDITIONALLY_REQUIRED"
                        reason = "Commercial IT/ITES offices in BBMP limits require Trade License unless operating from a designated SEZ/STPI IT Park."
                    else:
                        status = "NOT_APPLICABLE"
                        reason = "Activity does not fall under standard BBMP commercial trade schedules."
                else:
                    status = "NOT_APPLICABLE"
                    reason = f"Premises located in {profile.city}, {profile.state}. BBMP Trade License is exclusively applicable within Bengaluru municipal limits."

            # 2. Karnataka Shops and Commercial Establishments (e-Karmika)
            elif pid == "karnataka_shops_act":
                if profile.state == "Karnataka":
                    status = "ELIGIBLE_MANDATORY"
                    reason = f"Statutory requirement under Karnataka Shops & Establishments Act 1961 for any commercial venture operating in the state (Employee count: {profile.employee_count})."
                else:
                    status = "NOT_APPLICABLE"
                    reason = "Outside Karnataka State jurisdiction."

            # 3. K-Swift Industry Clearance
            elif pid == "kswift_industry_clearance":
                if profile.state == "Karnataka":
                    if profile.activity_type in ["Manufacturing", "Industrial Processing", "Warehousing"] or profile.annual_turnover_inr >= 50000000:
                        status = "ELIGIBLE_MANDATORY"
                        reason = "Industrial setup or high-turnover enterprise qualifying for single-window facilitation under Karnataka Industries Facilitation Act."
                    else:
                        status = "ELIGIBLE_OPTIONAL"
                        reason = "Optional for small commercial service firms; standard MSME registrations apply via Seva Sindhu or Udyam."
                else:
                    status = "NOT_APPLICABLE"
                    reason = "K-Swift single window applies solely within Karnataka."

            # 4. FSSAI Food License
            elif pid == "fssai_food_license":
                if profile.involves_food_handling or profile.activity_type in ["Food & Beverage", "Catering", "Cloud Kitchen", "Restaurant"]:
                    status = "ELIGIBLE_MANDATORY"
                    if profile.annual_turnover_inr < 1200000:
                        reason = "Mandatory Basic FSSAI Registration (Form A) for Food Business Operators with turnover < ₹12 Lakhs."
                    elif profile.annual_turnover_inr <= 200000000:
                        reason = "Mandatory State FSSAI License (Form B) for annual turnover between ₹12 Lakhs and ₹20 Crores."
                    else:
                        reason = "Mandatory Central FSSAI License for turnover exceeding ₹20 Crores or multi-state chains."
                else:
                    status = "NOT_APPLICABLE"
                    reason = "Business does not involve manufacturing, storing, or serving food products."

            # 5. GST Registration
            elif pid == "gst_registration":
                threshold = 4000000 if profile.activity_type in ["Retail", "Manufacturing"] else 2000000
                if profile.is_interstate_trade:
                    status = "ELIGIBLE_MANDATORY"
                    reason = "Mandatory under Section 24 of CGST Act because the business conducts inter-state supply or online e-commerce sales."
                elif profile.annual_turnover_inr >= threshold:
                    status = "ELIGIBLE_MANDATORY"
                    reason = f"Mandatory registration as annual turnover (₹{profile.annual_turnover_inr:,.0f}) meets or exceeds the statutory threshold of ₹{threshold:,.0f}."
                else:
                    status = "ELIGIBLE_OPTIONAL"
                    reason = f"Current turnover (₹{profile.annual_turnover_inr:,.0f}) is below threshold (₹{threshold:,.0f}). Voluntary registration recommended for claiming Input Tax Credit (ITC)."

            # 6. KSPCB Pollution Clearance
            elif pid == "kspcb_pollution_clearance":
                if profile.state == "Karnataka":
                    if profile.generates_industrial_waste or profile.activity_type in ["Manufacturing", "Industrial Processing"]:
                        status = "ELIGIBLE_MANDATORY"
                        reason = "Mandatory Consent for Establishment (CFE) and Operation (CFO) under Water & Air Acts for manufacturing / waste-generating units."
                    elif profile.activity_type in ["Healthcare", "Automobile Workshop"]:
                        status = "CONDITIONALLY_REQUIRED"
                        reason = "Requires Bio-Medical Waste Authorization or Green/Orange category effluent verification."
                    else:
                        status = "NOT_APPLICABLE"
                        reason = "Activity falls in White/Exempted category with zero industrial effluent discharge."
                else:
                    status = "NOT_APPLICABLE"
                    reason = "Non-Karnataka jurisdiction."

            # 7. Karnataka Fire & Emergency Services NOC
            elif pid == "karnataka_fire_noc":
                if profile.state == "Karnataka":
                    if profile.building_height_meters >= 15.0 or profile.floor_area_sqft >= 5000 or (profile.activity_type == "Healthcare" and profile.floor_area_sqft >= 3000):
                        status = "ELIGIBLE_MANDATORY"
                        reason = f"Premises parameters (Height: {profile.building_height_meters}m, Area: {profile.floor_area_sqft} sq.ft) trigger mandatory Fire NOC under Karnataka Fire Force Act & NBC 2016."
                    elif profile.activity_type in ["Food & Beverage", "Retail", "Hospitality"] and profile.floor_area_sqft >= 2000:
                        status = "CONDITIONALLY_REQUIRED"
                        reason = "Commercial assembly venue; local municipal inspector may require Fire clearance certificate if seating exceeds 50."
                    else:
                        status = "NOT_APPLICABLE"
                        reason = "Low-rise small premises (<15m height, <5000 sq.ft) exempt from formal State Fire NOC."
                else:
                    status = "NOT_APPLICABLE"
                    reason = "Outside Karnataka State jurisdiction."

            # 8. e-JanMa Vital Records
            elif pid == "ejanma_vital_records":
                status = "CONDITIONALLY_REQUIRED"
                reason = "Required as primary identification and legal heir baseline when registering family-owned establishments, succession claims, or local domicile perks."

            eval_item = PermitEvaluation(
                permit_id=pid,
                permit_name=name,
                kannada_name=kannada,
                issuing_authority=authority,
                statutory_act=act,
                category=category,
                official_portal=portal,
                sakala_sla_days=sla,
                status=status,
                reason=reason,
                required_documents=docs,
                fee_structure=fees,
                application_steps=steps
            )

            if status == "ELIGIBLE_MANDATORY":
                mandatory.append(eval_item)
                if sla and sla > max_sla:
                    max_sla = sla
            elif status in ["ELIGIBLE_OPTIONAL", "CONDITIONALLY_REQUIRED"]:
                conditional.append(eval_item)
            else:
                exempted.append(eval_item)

        recs = [
            f"Based on your activity '{profile.activity_type}' in {profile.city}, {len(mandatory)} permits are legally mandatory before commencing operations.",
            f"Maximum expected turnaround under Karnataka Sakala Services Act is approximately {max_sla} working days.",
            "Always submit your Seva Sindhu / e-Karmika registration within 30 days of commercial launch to avoid penalties."
        ]
        if profile.premises_type == "Residential":
            recs.append("Operating from residential premises in Bengaluru requires verifying BBMP road width (min 40ft) and commercial zonal permissibility.")

        summary_text = (
            f"Evaluated {len(self.permits)} statutory approvals for {profile.activity_type} in {profile.city}, {profile.state}. "
            f"Found {len(mandatory)} Mandatory approvals, {len(conditional)} Conditional/Optional permits, and {len(exempted)} Exempted."
        )

        return EligibilityAssessmentResponse(
            summary=summary_text,
            total_evaluated=len(self.permits),
            mandatory_permits=mandatory,
            conditional_permits=conditional,
            exempted_permits=exempted,
            estimated_total_sla_days=max_sla,
            recommendations=recs
        )
