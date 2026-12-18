import re
from typing import List, Dict, Any, Tuple
from pathlib import Path
import json
from .models import ChatRequest, ChatResponse, UserProfileInput
from .rules_engine import EligibilityRulesEngine

DATA_PATH = Path(__file__).parent.parent / "data" / "permits.json"

class NLPEngine:
    def __init__(self, data_path: Path = DATA_PATH):
        self.rules_engine = EligibilityRulesEngine(data_path)
        with open(data_path, "r", encoding="utf-8") as f:
            self.permits = json.load(f)

    def extract_intent_and_entities(self, query: str) -> Dict[str, Any]:
        q_lower = query.lower()
        entities = {
            "city": "Bengaluru" if ("bengaluru" in q_lower or "bangalore" in q_lower) else "Karnataka",
            "is_food": any(w in q_lower for w in ["food", "restaurant", "cafe", "kitchen", "bakery", "snack", "catering", "hotel", "beverage"]),
            "is_manufacturing": any(w in q_lower for w in ["factory", "manufacturing", "plant", "industrial", "fabrication", "chemical", "processing"]),
            "is_retail": any(w in q_lower for w in ["retail", "shop", "store", "supermarket", "boutique", "grocery"]),
            "is_it": any(w in q_lower for w in ["it", "software", "tech", "app", "saas", "startup", "consulting"]),
            "mentions_bbmp": "bbmp" in q_lower or "trade license" in q_lower,
            "mentions_fire": "fire" in q_lower or "noc" in q_lower,
            "mentions_gst": "gst" in q_lower or "tax" in q_lower or "turnover" in q_lower,
            "mentions_pollution": "pollution" in q_lower or "kspcb" in q_lower or "waste" in q_lower,
            "mentions_sakala": "sakala" in q_lower or "time" in q_lower or "days" in q_lower or "sla" in q_lower
        }

        # Extract potential turnover numbers
        turnover_match = re.search(r'(\d+)\s*(lakh|lakhs|crore|crores|cr|l)', q_lower)
        if turnover_match:
            val = float(turnover_match.group(1))
            unit = turnover_match.group(2)
            if "cr" in unit:
                entities["turnover"] = val * 10000000
            else:
                entities["turnover"] = val * 100000

        return entities

    def generate_chat_response(self, request: ChatRequest) -> ChatResponse:
        query = request.message
        q_lower = query.lower()
        entities = self.extract_intent_and_entities(query)
        
        matched_permits = []
        official_links = []
        suggestions = []

        # Knowledge retrieval
        for p in self.permits:
            p_text = f"{p['name']} {p['category']} {p['description']} {' '.join(p['eligibility_rules']['applicable_activities'])}".lower()
            relevance_score = 0

            # Activity matching
            if entities["is_food"] and p["id"] == "fssai_food_license":
                relevance_score += 10
            if (entities["is_food"] or entities["is_retail"]) and p["id"] in ["bbmp_trade_license", "karnataka_shops_act"]:
                relevance_score += 8
            if entities["is_it"] and p["id"] in ["karnataka_shops_act", "gst_registration"]:
                relevance_score += 9
            if entities["is_manufacturing"] and p["id"] in ["kswift_industry_clearance", "kspcb_pollution_clearance"]:
                relevance_score += 10
            if entities["mentions_bbmp"] and p["id"] == "bbmp_trade_license":
                relevance_score += 12
            if entities["mentions_fire"] and p["id"] == "karnataka_fire_noc":
                relevance_score += 12
            if entities["mentions_gst"] and p["id"] == "gst_registration":
                relevance_score += 12
            if entities["mentions_pollution"] and p["id"] == "kspcb_pollution_clearance":
                relevance_score += 12
            if entities["mentions_sakala"] and p.get("sakala_sla_days"):
                relevance_score += 3

            # Generic word overlap
            for word in q_lower.split():
                if len(word) > 3 and word in p_text:
                    relevance_score += 1

            if relevance_score >= 3:
                matched_permits.append((relevance_score, p))

        matched_permits.sort(key=lambda x: x[0], reverse=True)
        top_permits = [item[1] for item in matched_permits[:3]]

        # Build conversational reply
        if not top_permits:
            # Fallback general legal guidance
            reply = (
                "LegalEase analyzes permit eligibility across Karnataka state and municipal departments. "
                "To advise you accurately, could you mention: \n"
                "1. **Nature of business** (e.g., Cafe, Retail Store, Tech Startup, Manufacturing)?\n"
                "2. **Location** (e.g., Bengaluru BBMP ward, Mysuru, Hubballi)?\n"
                "3. **Estimated annual turnover and premises type** (Commercial vs Residential)?\n\n"
                "You can also use our **Interactive Eligibility Checker** in the next tab to get a full statutory evaluation."
            )
            suggestions = [
                "I want to open a cafe in Koramangala Bengaluru",
                "What permits are needed for an IT consulting firm?",
                "What are the rules for BBMP Trade License in a residential area?",
                "Do I need FSSAI for cloud kitchen under ₹12 Lakhs?"
            ]
        else:
            p_names = [p["name"] for p in top_permits]
            official_links = [{"name": p["name"], "url": p["official_portal"]} for p in top_permits]
            
            lines = [f"Based on your query, here is the statutory legal guidance for **{p_names[0]}**" + (f" and related permits ({', '.join(p_names[1:])})" if len(p_names) > 1 else "") + ":\n"]

            for p in top_permits:
                lines.append(f"### 📋 {p['name']} ({p.get('kannada_name', '')})")
                lines.append(f"- **Issuing Authority**: {p['issuing_authority']} (*{p['statutory_act']}*)")
                lines.append(f"- **Key Purpose**: {p['description']}")
                lines.append(f"- **Statutory SLA**: **{p.get('sakala_sla_days', 14)} days** under the Karnataka Sakala Services Act.")
                lines.append(f"- **Official Portal**: [{p['official_portal']}]({p['official_portal']})")
                conditions = p.get("eligibility_rules", {}).get("conditions", [])
                if conditions:
                    lines.append("- **Eligibility Criteria**:")
                    for cond in conditions[:3]:
                        lines.append(f"  • {cond}")
                lines.append("- **Mandatory Documents Required**:")
                for doc in p["required_documents"][:4]:
                    lines.append(f"  • {doc}")
                lines.append(f"- **Application Procedure Summary**: {p['application_steps'][0]} → {p['application_steps'][1]} → {p['application_steps'][-1]}.\n")

            if "turnover" in entities:
                t_val = entities["turnover"]
                lines.append(f"\n> 💰 **Turnover-Based Eligibility Note (₹{t_val:,.0f})**:")
                if entities["is_food"]:
                    tier = "Basic Registration" if t_val < 1200000 else ("State License" if t_val <= 200000000 else "Central License")
                    lines.append(f"> • FSSAI Tier: **{tier}** applies at ₹{t_val:,.0f}.")
                gst_thresh = 2000000 if entities["is_it"] else 4000000
                gst_status = "Mandatory" if t_val >= gst_thresh else "Optional (Voluntary)"
                lines.append(f"> • GST Registration: **{gst_status}** (Threshold: ₹{gst_thresh:,.0f}).")

            if entities["is_food"]:
                lines.append("\n> **Important Note for Food Ventures**: FSSAI requires Basic Registration for turnover under ₹12 Lakhs (₹100/yr) and State License for ₹12L–₹20Cr. Within Bengaluru, BBMP Health Trade License is also strictly mandatory.")
            
            if "residential" in q_lower:
                lines.append("\n> ⚠️ **Zoning Alert**: Operating a commercial activity from a residential building in Bengaluru is subject to Revised Master Plan (RMP) 2015 and requires minimum 40-foot road width.")

            reply = "\n".join(lines)
            suggestions = [
                f"How do I apply online for {top_permits[0]['name']}?",
                "What are the fees and timeline under Sakala?",
                "Check full compliance checklist in Eligibility Checker"
            ]

        return ChatResponse(
            reply=reply,
            identified_permits=[p["name"] for p in top_permits],
            official_links=official_links,
            next_action_suggestions=suggestions
        )
