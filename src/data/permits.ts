export type ServiceCategory =
  | 'Scholarships'
  | 'Bus Pass'
  | 'Aadhaar & PAN'
  | 'Complaint Registration'
  | 'Municipal & Trade'
  | 'Labour & Employment'
  | 'Food & Health'
  | 'Taxation'
  | 'MSME & Industry'
  | 'Environment & Safety';

export interface PermitRequiredDoc {
  docTypeId: string;
  label: string;
  mandatory: boolean;
  acceptedExamples: string[];
  description: string;
}

export interface PermitDefinition {
  id: string;
  name: string;
  shortName: string;
  category: ServiceCategory;
  jurisdiction: string;
  issuingAuthority: string;
  description: string;
  officialPortalName: string;
  officialPortalUrl: string;
  lastVerified: string;
  feeEstimate: string;
  processingTimeline: string;
  eligibilityCriteria: string[];
  requiredDocuments: PermitRequiredDoc[];
  applicationSteps: string[];
}

export const PERMIT_KNOWLEDGE_BASE: PermitDefinition[] = [
  {
    id: 'karnataka-ssp-scholarship',
    name: 'Karnataka SSP & National Scholarship Portal (NSP) Schemes',
    shortName: 'Scholarship Eligibility (SSP / NSP)',
    category: 'Scholarships',
    jurisdiction: 'Karnataka & Pan-India',
    issuingAuthority: 'Centre for e-Governance (Govt. of Karnataka) / Ministry of Education',
    description:
      'Post-Matric, Pre-Matric, Vidyasiri, and Merit-cum-Means scholarships for school, undergraduate, postgraduate, and technical students.',
    officialPortalName: 'Karnataka State Scholarship Portal (SSP)',
    officialPortalUrl: 'https://ssp.postmatric.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (Zero Application Fee)',
    processingTimeline: '30 – 60 days after institutional verification',
    eligibilityCriteria: [
      'Applicant must be an Indian citizen (Karnataka domicile required for SSP; Pan-India for NSP).',
      'Enrolled full-time in a recognized school, PU, degree, diploma, or professional institution.',
      'Annual family income within scheme limits (typically <= ₹2.5L for SC/ST/OBC Post-Matric or <= ₹8L for EWS/Merit schemes).',
      'Active Aadhaar-seeded NPCI bank account in the student’s name for Direct Benefit Transfer (DBT).',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Student Aadhaar Card (e-KYC & NPCI Linked)',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card'],
        description: 'Used for UIDAI e-KYC authentication and DBT bank seeding.',
      },
      {
        docTypeId: 'income_caste_cert',
        label: 'Valid Caste & Income Certificate (with RD Number)',
        mandatory: true,
        acceptedExamples: ['Income Certificate', 'Caste Certificate', 'Nadakacheri RD Certificate'],
        description: 'Issued by Tahsildar / Nadakacheri with verifiable RD number.',
      },
      {
        docTypeId: 'bonafide_cert',
        label: 'Institution Bonafide / Study Certificate & College Fee Receipt',
        mandatory: true,
        acceptedExamples: ['Bonafide Certificate', 'Student ID Card', 'Fee Receipt'],
        description: 'Confirms current academic enrollment and course year.',
      },
      {
        docTypeId: 'marks_card',
        label: 'Previous Qualifying Examination Marks Card',
        mandatory: true,
        acceptedExamples: ['SSLC Marks Card', 'PUC Marks Card', 'Semester Marks Card'],
        description: 'Verifies pass status and minimum merit percentage if applicable.',
      },
      {
        docTypeId: 'bank_proof',
        label: 'Aadhaar-Seeded Student Bank Passbook',
        mandatory: false,
        acceptedExamples: ['Bank Statement', 'Bank Passbook', 'Cancelled Cheque'],
        description: 'Must be active and linked with Aadhaar for DBT disbursement.',
      },
    ],
    applicationSteps: [
      'Create an SSP student account using your Aadhaar number and complete e-KYC.',
      'Enter your Nadakacheri Caste & Income RD numbers for automatic revenue verification.',
      'Select your college/university via SATS or University ID and upload marks card & fee receipt.',
      'Verify that your bank account is Aadhaar-seeded (NPCI mapper active).',
      'Submit the application and download the acknowledgment for college nodal officer approval.',
    ],
  },
  {
    id: 'bmtc-ksrtc-bus-pass',
    name: 'BMTC / KSRTC Student & Citizen Bus Pass Application',
    shortName: 'Bus Pass Application',
    category: 'Bus Pass',
    jurisdiction: 'Karnataka (Bengaluru BMTC & Statewide KSRTC)',
    issuingAuthority: 'BMTC / KSRTC / Seva Sindhu Transport Services',
    description:
      'Concessional student bus passes and monthly/annual commuter passes for Bengaluru city (BMTC) and intercity Karnataka routes (KSRTC).',
    officialPortalName: 'Seva Sindhu / BMTC-KSRTC Bus Pass Portal',
    officialPortalUrl: 'https://sevasindhu.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: '₹150 – ₹1,450 (Student Concessional) | Standard Monthly Slab (General)',
    processingTimeline: '3 – 7 working days (Smart Card / Digital Pass)',
    eligibilityCriteria: [
      'Student Pass: Enrolled in a recognized Karnataka school, college, ITI, diploma, or degree institute.',
      'Senior Citizen Concession: Age 60 years or above with valid age & address proof.',
      'General / Monthly Pass: Valid photo ID and active residential or commuter route details.',
      'Route distance / stage eligibility verified for KSRTC mofussil or BMTC city zones.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Applicant Aadhaar Card or Government Photo ID',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'Voter ID', 'PAN Card'],
        description: 'Mandatory identity and age verification of the commuter.',
      },
      {
        docTypeId: 'bonafide_cert',
        label: 'School / College Bonafide Certificate & Fee Receipt (for Student Pass)',
        mandatory: true,
        acceptedExamples: ['Bonafide Certificate', 'Student ID Card', 'College Fee Receipt'],
        description: 'Required for student fare concession; institution must verify online/stamp.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Residential Address Proof (Aadhaar / Rental Agreement / Utility Bill)',
        mandatory: false,
        acceptedExamples: ['Rental Agreement', 'Electricity Bill', 'Aadhaar Card'],
        description: 'Determines boarding point and residential route eligibility.',
      },
    ],
    applicationSteps: [
      'Visit Seva Sindhu (sevasindhu.karnataka.gov.in) and select Student or General Bus Pass (BMTC / KSRTC).',
      'Authenticate via Aadhaar OTP or SATS Student ID.',
      'Upload institution fee receipt / bonafide certificate and recent passport-size photograph.',
      'Select your origin-destination bus stages and preferred BMTC/KSRTC pass counter.',
      'Pay the pass processing fee online and collect the Smart Card or download the digital pass.',
    ],
  },
  {
    id: 'aadhaar-enrolment-creation',
    name: 'Aadhaar Card Creation, Enrolment & Demographic Update (UIDAI)',
    shortName: 'Aadhaar Card Creation',
    category: 'Aadhaar & PAN',
    jurisdiction: 'Pan-India (incl. Karnataka Seva Kendras)',
    issuingAuthority: 'Unique Identification Authority of India (UIDAI)',
    description:
      'New Aadhaar enrolment for residents (adults and children/Baal Aadhaar) as well as address, mobile, and biometric updates at authorized Aadhaar Seva Kendras.',
    officialPortalName: 'MyAadhaar UIDAI Official Portal',
    officialPortalUrl: 'https://myaadhaar.uidai.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (New Enrolment) | ₹50 – ₹100 (Updates)',
    processingTimeline: '15 – 30 days after biometric capture',
    eligibilityCriteria: [
      'Applicant must be a resident of India (resided for 182 days or more in the preceding 12 months, or newborn/child).',
      'New enrolment requires in-person biometric capture (fingerprints, iris, photograph) at an Aadhaar Seva Kendra.',
      'Valid Proof of Identity (PoI), Proof of Address (PoA), and Date of Birth (DoB) document required.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Proof of Identity (Passport / PAN / Voter ID / Ration Card)',
        mandatory: true,
        acceptedExamples: ['PAN Card', 'Passport', 'Voter ID', 'Driving License'],
        description: 'UIDAI-approved photo identity document containing full name.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Proof of Address (Electricity Bill / Rental Agreement / Bank Statement)',
        mandatory: true,
        acceptedExamples: ['Electricity Bill', 'Rental Agreement', 'Bank Statement', 'Passport'],
        description: 'Recent utility bill (under 3 months) or registered rent agreement.',
      },
      {
        docTypeId: 'dob_proof',
        label: 'Date of Birth Proof (Birth Certificate / SSLC Marks Card / Passport)',
        mandatory: true,
        acceptedExamples: ['Birth Certificate', 'SSLC Marks Card', 'Passport'],
        description: 'Mandatory for age verification during new enrolment.',
      },
    ],
    applicationSteps: [
      'Book an appointment slot online via myaadhaar.uidai.gov.in or appointments.uidai.gov.in.',
      'Carry original Proof of Identity, Proof of Address, and Date of Birth documents to the Aadhaar Seva Kendra.',
      'Complete operator data entry, iris/fingerprint biometric capture, and photograph.',
      'Collect the 14-digit Enrolment ID (EID) acknowledgment slip.',
      'Track status and download e-Aadhaar PDF once generated on myAadhaar.',
    ],
  },
  {
    id: 'pan-card-creation',
    name: 'PAN Card Creation (Form 49A) & Instant e-PAN Service',
    shortName: 'PAN Card Creation',
    category: 'Aadhaar & PAN',
    jurisdiction: 'Pan-India',
    issuingAuthority: 'Income Tax Department (CBDT) via Protean (NSDL) / UTIITSL',
    description:
      'Application for a new 10-character Permanent Account Number (PAN) via Aadhaar-based Instant e-PAN or Form 49A physical PAN card.',
    officialPortalName: 'Income Tax e-Filing / Protean PAN Portal',
    officialPortalUrl: 'https://www.incometax.gov.in/iec/foportal/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (Instant e-PAN) | ₹107 (Physical PAN Card)',
    processingTimeline: 'Instant (e-PAN) | 7 – 15 working days (Physical Card)',
    eligibilityCriteria: [
      'Individual, HUF, company, partnership, or trust requiring tax/financial identification.',
      'Instant e-PAN requires an active Aadhaar linked with a working mobile number for OTP.',
      'Applicant must not already hold an existing allotted PAN (holding >1 PAN is prohibited under Section 272B).',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Proof of Identity (Aadhaar Card / Passport / Voter ID)',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'Passport', 'Voter ID'],
        description: 'Aadhaar alone suffices for paperless e-KYC PAN creation.',
      },
      {
        docTypeId: 'dob_proof',
        label: 'Date of Birth Proof (Aadhaar / Birth Certificate / SSLC Marks Card)',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'Birth Certificate', 'SSLC Marks Card'],
        description: 'Confirms legal date of birth matching Proof of Identity.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Proof of Address (Aadhaar / Bank Statement / Utility Bill)',
        mandatory: false,
        acceptedExamples: ['Aadhaar Card', 'Electricity Bill', 'Bank Statement'],
        description: 'Required for physical PAN card dispatch address.',
      },
    ],
    applicationSteps: [
      'For free Instant e-PAN: Visit incometax.gov.in, click "Instant e-PAN", and authenticate via Aadhaar OTP.',
      'For physical PAN card with signature: Apply via Protean (onlineservices.nsdl.com) or UTIITSL using Form 49A.',
      'Select Aadhaar e-KYC or upload Proof of Identity, Address, and Date of Birth scans.',
      'Pay ₹107 (domestic dispatch) if requesting physical card and download the 15-digit acknowledgment number.',
      'Download digitally signed e-PAN PDF or receive physical card via India Post.',
    ],
  },
  {
    id: 'citizen-complaint-registration',
    name: 'Citizen Grievance & Legal Complaint Registration (IPGRS / CPGRAMS / Consumer)',
    shortName: 'Complaint Registration',
    category: 'Complaint Registration',
    jurisdiction: 'Karnataka & Pan-India',
    issuingAuthority: 'Karnataka Janaspandana (IPGRS) / DARPG CPGRAMS / National Consumer Helpline',
    description:
      'Official digital grievance and legal complaint filing for public service delays, municipal issues, consumer fraud, and cyber incidents.',
    officialPortalName: 'Karnataka Janaspandana (IPGRS) / CPGRAMS',
    officialPortalUrl: 'https://ipgrs.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (Zero Filing Fee)',
    processingTimeline: 'Acknowledgment Instant | Resolution 15 – 30 days',
    eligibilityCriteria: [
      'Any citizen, student, or business experiencing service delay, municipal failure, consumer dispute, or cyber incident.',
      'Clear factual description including date, department/vendor name, and reference/invoice number.',
      'Supporting documentary evidence (receipts, screenshots, prior application ID) strengthens resolution.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Complainant Identity Proof (Aadhaar / PAN / Voter ID)',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'PAN Card', 'Voter ID'],
        description: 'Establishes complainant identity for official docket tracking.',
      },
      {
        docTypeId: 'complaint_evidence',
        label: 'Supporting Evidence (Invoice / Transaction Receipt / Application Slip / Notice)',
        mandatory: true,
        acceptedExamples: ['Invoice', 'Payment Receipt', 'Grievance Evidence', 'Screenshot', 'Application Slip'],
        description: 'Primary proof substantiating the grievance or service failure.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Address / Jurisdiction Proof (for Municipal or Local Ward Complaints)',
        mandatory: false,
        acceptedExamples: ['Electricity Bill', 'Rental Agreement', 'Aadhaar Card'],
        description: 'Maps municipal or local authority jurisdiction.',
      },
    ],
    applicationSteps: [
      'Identify the right portal: Karnataka IPGRS (ipgrs.karnataka.gov.in) for state services, CPGRAMS (pgportal.gov.in) for central departments, Consumer Helpline (consumerhelpline.gov.in) for e-commerce/retail disputes, or cybercrime.gov.in for cyber fraud.',
      'Verify and seal your supporting evidence (receipts, screenshots, prior notice) in the LegalEase Vault.',
      'Draft a concise factual statement with dates, transaction/application IDs, and specific relief requested.',
      'Submit the grievance online and save the unique Docket / Grievance Registration Number.',
      'Track escalation timelines and appeal if unresolved beyond the citizen charter window.',
    ],
  },
  {
    id: 'bbmp-trade-license',
    name: 'BBMP / Municipal Trade License',
    shortName: 'Trade License',
    category: 'Municipal & Trade',
    jurisdiction: 'Karnataka (Bengaluru / ULBs)',
    issuingAuthority: 'Bruhat Bengaluru Mahanagara Palike (BBMP) / Municipal Corporation',
    description:
      'Mandatory municipal approval before commencing any commercial, retail, hospitality, or service activity within city or town municipal limits in Karnataka.',
    officialPortalName: 'BBMP Trade License / Seva Sindhu Portal',
    officialPortalUrl: 'https://sevasindhu.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: '₹500 – ₹15,000 / year (based on zone & area)',
    processingTimeline: '7 – 15 working days',
    eligibilityCriteria: [
      'Applicant must be at least 18 years old and legally competent to contract.',
      'Business premises must be located in an approved commercial or permissible mixed-use zone.',
      'No pending municipal property tax arrears on the commercial premises.',
      'Valid consent or registered lease/rental agreement from the property owner.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Applicant Identity Proof (Aadhaar / PAN / Passport)',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'PAN Card', 'Passport'],
        description: 'Government-issued photo identity of the proprietor or authorized signatory.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Commercial Lease Agreement or Property Ownership Deed',
        mandatory: true,
        acceptedExamples: ['Rental Agreement', 'Lease Agreement', 'Sale Deed'],
        description: 'Valid proof of legal possession of the business premises.',
      },
      {
        docTypeId: 'property_tax_receipt',
        label: 'Latest Property Tax Receipt & Khata Extract',
        mandatory: true,
        acceptedExamples: ['BBMP Property Tax Receipt', 'Khata Extract', 'Electricity Bill'],
        description: 'Confirms up-to-date municipal tax compliance and commercial assessment.',
      },
      {
        docTypeId: 'owner_noc',
        label: 'Property Owner No Objection Certificate (NOC)',
        mandatory: false,
        acceptedExamples: ['Owner NOC Letter'],
        description: 'Required when operating from rented or leased commercial premises.',
      },
    ],
    applicationSteps: [
      'Verify zoning classification of your premises under the local municipal master plan.',
      'Prepare scanned copies of identity proof, lease agreement, and latest property tax receipt.',
      'Submit the Trade License application online via the BBMP or Seva Sindhu portal.',
      'Pay the zone-based license fee and download the provisional acknowledgment.',
      'Complete Health Officer / Revenue Inspector verification if triggered by trade category.',
    ],
  },
  {
    id: 'karnataka-shops-act',
    name: 'Karnataka Shops & Commercial Establishments Registration',
    shortName: 'Shops & Establishments',
    category: 'Labour & Employment',
    jurisdiction: 'Karnataka (Statewide)',
    issuingAuthority: 'Department of Labour, Government of Karnataka (e-Karmika)',
    description:
      'Statutory registration required within 30 days of starting any shop, office, IT/ITES unit, clinic, or commercial establishment in Karnataka.',
    officialPortalName: 'e-Karmika Karnataka Labour Portal',
    officialPortalUrl: 'https://ekarmika.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: '₹300 – ₹12,500 (depends on employee headcount)',
    processingTimeline: '3 – 7 working days',
    eligibilityCriteria: [
      'Establishment must operate within Karnataka (commercial shop, office, consultancy, or service center).',
      'Application must be filed within 30 days of commencement of business.',
      'Establishments with 0 to 1,000+ employees are covered under tiered fee slabs.',
      'Valid employer identity and commercial address proof required.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Employer / Proprietor Identity & PAN Proof',
        mandatory: true,
        acceptedExamples: ['PAN Card', 'Aadhaar Card'],
        description: 'PAN and Aadhaar of the employer, managing partner, or director.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Establishment Address Proof (Lease / Utility Bill)',
        mandatory: true,
        acceptedExamples: ['Rental Agreement', 'Lease Agreement', 'Electricity Bill'],
        description: 'Proof of commercial premises within Karnataka.',
      },
      {
        docTypeId: 'incorporation_proof',
        label: 'Business Constitution Proof (Partnership / COI / GST)',
        mandatory: false,
        acceptedExamples: ['Certificate of Incorporation', 'Partnership Deed', 'GST Certificate'],
        description: 'Required if the applicant is a company, LLP, or partnership firm.',
      },
    ],
    applicationSteps: [
      'Register on the e-Karmika Karnataka portal using employer credentials.',
      'Fill Form A with establishment name, nature of business, and employee count.',
      'Upload identity proof, premises lease/utility proof, and entity documents.',
      'Pay the statutory registration fee online via Khajane-II challan.',
      'Download the digitally signed Registration Certificate (Form C).',
    ],
  },
  {
    id: 'fssai-food-license',
    name: 'FSSAI Food Business Registration / State License',
    shortName: 'FSSAI Food License',
    category: 'Food & Health',
    jurisdiction: 'Karnataka & Pan-India',
    issuingAuthority: 'Food Safety and Standards Authority of India (FSSAI) / Karnataka FDA',
    description:
      'Mandatory food safety registration or license for restaurants, cloud kitchens, cafes, bakeries, food manufacturers, and grocery retailers.',
    officialPortalName: 'FoSCoS FSSAI Portal',
    officialPortalUrl: 'https://foscos.fssai.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: '₹100/year (Basic < ₹12L turnover) | ₹2,000–₹5,000/year (State License)',
    processingTimeline: '7 – 30 working days',
    eligibilityCriteria: [
      'Basic Registration applies to petty food businesses with annual turnover up to ₹12 lakh.',
      'State License applies to food businesses operating in Karnataka with turnover between ₹12 lakh and ₹20 crore.',
      'Premises must meet basic hygiene, potable water, and food-grade storage norms.',
      'Food Safety Management System (FSMS) declaration required for State License.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Photo ID & Address Proof of Proprietor / Partners',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'PAN Card', 'Voter ID'],
        description: 'Valid government photo ID of the food business operator.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Kitchen / Business Premises Possession Proof',
        mandatory: true,
        acceptedExamples: ['Rental Agreement', 'Lease Agreement', 'Property Tax Receipt'],
        description: 'Rental agreement, NOC, or ownership deed of the food preparation premises.',
      },
      {
        docTypeId: 'food_safety_plan',
        label: 'FSMS Declaration / Food Category & Layout Plan',
        mandatory: false,
        acceptedExamples: ['FSMS Plan', 'Layout Plan', 'Water Test Report'],
        description: 'Mandatory for State License applicants (turnover above ₹12 lakh).',
      },
    ],
    applicationSteps: [
      'Determine whether Basic Registration or State License applies based on turnover and capacity.',
      'Create an account on the FoSCoS portal (foscos.fssai.gov.in) and select Karnataka.',
      'Upload Form A / Form B documents, premises proof, and FSMS declaration.',
      'Pay the applicable annual fee and track inspection status on FoSCoS.',
      'Display the 14-digit FSSAI License Number prominently at your premises and packaging.',
    ],
  },
  {
    id: 'gst-registration',
    name: 'Goods & Services Tax (GST) Registration',
    shortName: 'GST Registration',
    category: 'Taxation',
    jurisdiction: 'Pan-India (incl. Karnataka)',
    issuingAuthority: 'Goods & Services Tax Network (GSTN) / CBIC',
    description:
      'Tax registration required for businesses exceeding turnover thresholds, inter-state suppliers, and e-commerce sellers.',
    officialPortalName: 'Official GST Portal',
    officialPortalUrl: 'https://www.gst.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (Zero Government Fee)',
    processingTimeline: '3 – 7 working days',
    eligibilityCriteria: [
      'Mandatory if aggregate annual turnover exceeds ₹40 lakh (goods) or ₹20 lakh (services) in Karnataka.',
      'Mandatory regardless of turnover for inter-state taxable supplies or e-commerce operators.',
      'Valid Indian PAN and active Aadhaar-linked mobile number required for OTP authentication.',
      'Principal place of business address in India must be verifiable.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'pan_card',
        label: 'Permanent Account Number (PAN) Card',
        mandatory: true,
        acceptedExamples: ['PAN Card'],
        description: 'PAN of the proprietor, partnership, or company.',
      },
      {
        docTypeId: 'identity_proof',
        label: 'Aadhaar Card of Authorized Signatory',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card'],
        description: 'Used for Aadhaar e-KYC authentication during GST REG-01 filing.',
      },
      {
        docTypeId: 'premises_proof',
        label: 'Principal Place of Business Proof (Electricity Bill / Lease)',
        mandatory: true,
        acceptedExamples: ['Electricity Bill', 'Rental Agreement', 'Property Tax Receipt'],
        description: 'Recent utility bill (under 2 months) plus lease/NOC if rented.',
      },
      {
        docTypeId: 'bank_proof',
        label: 'Bank Account Proof (Cancelled Cheque / Statement)',
        mandatory: false,
        acceptedExamples: ['Bank Statement', 'Cancelled Cheque'],
        description: 'Required during registration or within 30 days of GSTIN issuance.',
      },
    ],
    applicationSteps: [
      'Generate a Temporary Reference Number (TRN) on gst.gov.in using PAN, email, and mobile.',
      'Complete Part B of Form GST REG-01 with HSN/SAC codes and business address.',
      'Upload PAN, Aadhaar, premises proof, and owner consent/NOC.',
      'Complete Aadhaar authentication via OTP link sent to the signatory.',
      'Receive GSTIN certificate (Form GST REG-06) upon officer verification.',
    ],
  },
  {
    id: 'udyam-msme',
    name: 'Udyam MSME Registration',
    shortName: 'Udyam MSME',
    category: 'MSME & Industry',
    jurisdiction: 'Pan-India (incl. Karnataka)',
    issuingAuthority: 'Ministry of Micro, Small & Medium Enterprises, Govt. of India',
    description:
      'Official enterprise recognition unlocking Karnataka & Central MSME subsidies, priority sector lending, and tender preferences.',
    officialPortalName: 'Udyam Registration Portal',
    officialPortalUrl: 'https://udyamregistration.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Free (Zero Government Fee)',
    processingTimeline: 'Instant – 2 working days',
    eligibilityCriteria: [
      'Micro: Investment in plant/machinery <= ₹1 crore and turnover <= ₹5 crore.',
      'Small: Investment <= ₹10 crore and turnover <= ₹50 crore.',
      'Medium: Investment <= ₹50 crore and turnover <= ₹250 crore.',
      'Applicant must hold a valid Aadhaar and PAN linked to the enterprise.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'identity_proof',
        label: 'Aadhaar Number of Proprietor / Managing Partner / Director',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card'],
        description: 'Aadhaar OTP verification is mandatory for Udyam filing.',
      },
      {
        docTypeId: 'pan_card',
        label: 'PAN Card of Individual or Enterprise',
        mandatory: true,
        acceptedExamples: ['PAN Card'],
        description: 'PAN is validated directly against Income Tax & GSTN databases.',
      },
      {
        docTypeId: 'bank_proof',
        label: 'Business Bank Account Details (IFSC & Account No.)',
        mandatory: false,
        acceptedExamples: ['Bank Statement', 'Cancelled Cheque'],
        description: 'Captured on the Udyam portal for enterprise verification.',
      },
    ],
    applicationSteps: [
      'Visit udyamregistration.gov.in and select "For New Entrepreneurs".',
      'Authenticate Aadhaar via OTP and validate enterprise PAN details.',
      'Select NIC 2-digit/5-digit codes matching your manufacturing or service activity.',
      'Declare investment and previous fiscal turnover (auto-fetched if ITR/GST linked).',
      'Download the permanent e-Udyam Registration Certificate with QR verification.',
    ],
  },
  {
    id: 'kspcb-consent',
    name: 'KSPCB Consent for Establishment & Operation (CFE / CFO)',
    shortName: 'KSPCB Pollution Consent',
    category: 'Environment & Safety',
    jurisdiction: 'Karnataka (Statewide)',
    issuingAuthority: 'Karnataka State Pollution Control Board (KSPCB)',
    description:
      'Environmental clearance required prior to establishing or operating manufacturing units, workshops, clinics, hotels, or effluent-generating facilities in Karnataka.',
    officialPortalName: 'KSPCB XGN / Karnataka Udyog Mitra',
    officialPortalUrl: 'https://kspcb.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'Based on capital investment & Red/Orange/Green/White category',
    processingTimeline: '15 – 45 working days',
    eligibilityCriteria: [
      'Applies to Red, Orange, and Green category industries/establishments in Karnataka.',
      'White category non-polluting units require only online intimation rather than full consent.',
      'Site location must comply with KSPCB siting guidelines and industrial zoning norms.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'premises_proof',
        label: 'Site Plan, Land Conversion / KIADB Allotment / Lease Deed',
        mandatory: true,
        acceptedExamples: ['Lease Agreement', 'Sale Deed', 'KIADB Allotment'],
        description: 'Confirms lawful industrial or commercial land use.',
      },
      {
        docTypeId: 'identity_proof',
        label: 'Authorized Signatory Identity & Incorporation Proof',
        mandatory: true,
        acceptedExamples: ['PAN Card', 'Aadhaar Card', 'Certificate of Incorporation'],
        description: 'Identity and legal entity details of the project proponent.',
      },
      {
        docTypeId: 'project_report',
        label: 'Project Report with Effluent / Emission & Waste Management Plan',
        mandatory: true,
        acceptedExamples: ['Project Report', 'Process Flow', 'CA Capital Certificate'],
        description: 'Details raw materials, water consumption, ETP/STP, and capital investment.',
      },
    ],
    applicationSteps: [
      'Classify your industrial/commercial activity under KSPCB Red, Orange, Green, or White category.',
      'Apply for Consent for Establishment (CFE) on the KSPCB XGN / Udyog Mitra portal before construction.',
      'Upload site plan, CA-certified capital investment certificate, and pollution control plan.',
      'After installation of machinery and pollution controls, apply for Consent for Operation (CFO).',
    ],
  },
  {
    id: 'karnataka-fire-noc',
    name: 'Karnataka Fire & Emergency Services NOC',
    shortName: 'Fire Safety NOC',
    category: 'Environment & Safety',
    jurisdiction: 'Karnataka (Statewide)',
    issuingAuthority: 'Karnataka State Fire and Emergency Services',
    description:
      'Fire safety clearance required for high-rise commercial buildings, assembly halls, hospitals, schools, hotels, and hazardous storage units.',
    officialPortalName: 'Karnataka Fire NOC / Seva Sindhu',
    officialPortalUrl: 'https://sevasindhu.karnataka.gov.in/',
    lastVerified: '2026-11-15',
    feeEstimate: 'As per built-up area & occupancy classification',
    processingTimeline: '15 – 30 working days',
    eligibilityCriteria: [
      'Mandatory for buildings >= 15 meters height or specific commercial/assembly occupancies.',
      'Premises must conform to National Building Code (NBC) Part IV fire safety norms.',
      'Required fire extinguishers, hydrant/sprinkler systems, and unobstructed exit routes must be installed.',
    ],
    requiredDocuments: [
      {
        docTypeId: 'premises_proof',
        label: 'Sanctioned Building Plan & Ownership / Lease Proof',
        mandatory: true,
        acceptedExamples: ['Building Plan', 'Lease Agreement', 'Sale Deed'],
        description: 'Approved architectural floor plans showing exits, staircases, and setbacks.',
      },
      {
        docTypeId: 'identity_proof',
        label: 'Applicant / Building Owner Identity Proof',
        mandatory: true,
        acceptedExamples: ['Aadhaar Card', 'PAN Card'],
        description: 'Identity of the building owner or authorized establishment occupier.',
      },
      {
        docTypeId: 'fire_equipment_report',
        label: 'Fire Safety Installation & Equipment Checklist',
        mandatory: true,
        acceptedExamples: ['Fire Safety Report', 'Inspection Checklist'],
        description: 'Inventory of extinguishers, alarms, hydrants, and emergency lighting.',
      },
    ],
    applicationSteps: [
      'Prepare NBC-compliant architectural drawings showing fire exits and safety systems.',
      'Submit the application via Seva Sindhu / Karnataka Fire Services portal.',
      'Facilitate on-site inspection by the District Fire Officer.',
      'Obtain Fire Clearance / Compliance Certificate prior to final Occupancy or Trade License.',
    ],
  },
];

export function findPermitById(id: string): PermitDefinition | undefined {
  return PERMIT_KNOWLEDGE_BASE.find((p) => p.id === id);
}

export interface EligibilityRuleInput {
  permitId: string;
  state: string;
  businessType: string;
  premisesType: 'owned' | 'rented' | 'home_office';
  annualTurnoverLakhs: number;
  employeeCount: number;
  annualFamilyIncomeLakhs?: number;
  busPassCategory?: 'student' | 'general' | 'senior_citizen';
  complaintCategory?: 'public_service' | 'consumer' | 'municipal' | 'cyber';
  verifiedDocTypes: string[];
}

export interface EligibilityRuleResult {
  permit: PermitDefinition;
  eligibilityStatus: 'eligible' | 'partial' | 'ineligible';
  verifiedCriteria: string[];
  missingRequirements: string[];
  matchedMandatoryCount: number;
  totalMandatoryCount: number;
}

export function evaluateEligibilityRules(input: EligibilityRuleInput): EligibilityRuleResult {
  const permit = findPermitById(input.permitId) || PERMIT_KNOWLEDGE_BASE[0];
  const verifiedCriteria: string[] = [];
  const missingRequirements: string[] = [];

  const normalizedState = input.state.trim().toLowerCase();
  const isKarnataka =
    normalizedState.includes('karnataka') ||
    normalizedState.includes('bengaluru') ||
    normalizedState.includes('bangalore') ||
    normalizedState.includes('mysuru') ||
    normalizedState.includes('hubballi');
  const isPanIndia = permit.jurisdiction.toLowerCase().includes('pan-india');

  if (isPanIndia || isKarnataka) {
    verifiedCriteria.push(`Jurisdiction aligned: ${input.state || 'Karnataka'} is covered under ${permit.issuingAuthority}.`);
  } else {
    missingRequirements.push(`Jurisdiction mismatch: ${permit.name} applies to Karnataka; verify state-specific portal for ${input.state}.`);
  }

  // Service & permit-specific statutory rule checks
  const familyIncome = typeof input.annualFamilyIncomeLakhs === 'number' ? input.annualFamilyIncomeLakhs : 2.0;

  if (permit.id === 'karnataka-ssp-scholarship') {
    if (familyIncome <= 2.5) {
      verifiedCriteria.push(`Family income ₹${familyIncome}L satisfies Karnataka SSP Post-Matric & Vidyasiri threshold (<= ₹2.5L).`);
    } else if (familyIncome <= 8.0) {
      verifiedCriteria.push(`Family income ₹${familyIncome}L qualifies under NSP Merit / EWS Central Sector Scholarship slabs (<= ₹8L).`);
    } else {
      missingRequirements.push(`Income threshold check: Annual family income ₹${familyIncome}L exceeds standard ₹2.5L–₹8L SSP/NSP means-tested limits.`);
    }
  } else if (permit.id === 'bmtc-ksrtc-bus-pass') {
    const passType = input.busPassCategory || 'student';
    if (passType === 'student') {
      verifiedCriteria.push('Student concession slab selected: Eligible for subsidized BMTC/KSRTC academic route pass.');
    } else if (passType === 'senior_citizen') {
      verifiedCriteria.push('Senior Citizen slab selected: Eligible for 25% concession on KSRTC/BMTC services (age 60+ verification required).');
    } else {
      verifiedCriteria.push('General Commuter slab selected: Eligible for monthly/annual BMTC or KSRTC pass.');
    }
  } else if (permit.id === 'aadhaar-enrolment-creation') {
    verifiedCriteria.push('Resident enrolment rule: In-person biometric capture at an authorized Aadhaar Seva Kendra is required after document verification.');
  } else if (permit.id === 'pan-card-creation') {
    verifiedCriteria.push('CBDT single-PAN rule: Applicant eligible provided no prior PAN has been allotted.');
  } else if (permit.id === 'citizen-complaint-registration') {
    const cCat = input.complaintCategory || 'public_service';
    const portalMap: Record<string, string> = {
      public_service: 'Karnataka Janaspandana (IPGRS) / CPGRAMS',
      consumer: 'National Consumer Helpline (consumerhelpline.gov.in)',
      municipal: 'BBMP Sahaya 2.0 / Karnataka Municipal IPGRS',
      cyber: 'National Cyber Crime Portal (cybercrime.gov.in / Helpline 1930)',
    };
    verifiedCriteria.push(`Grievance routed to ${portalMap[cCat] || 'Official Grievance Portal'}.`);
  } else if (permit.id === 'gst-registration') {
    if (input.annualTurnoverLakhs >= 20) {
      verifiedCriteria.push(`Turnover threshold met (${input.annualTurnoverLakhs}L): Mandatory or standard GST threshold satisfied.`);
    } else {
      verifiedCriteria.push('Voluntary GST registration allowed below ₹20L/₹40L threshold (mandatory if inter-state or e-commerce).');
    }
  } else if (permit.id === 'fssai-food-license') {
    if (input.annualTurnoverLakhs <= 12) {
      verifiedCriteria.push(`Annual turnover ₹${input.annualTurnoverLakhs}L qualifies for FSSAI Basic Registration (Form A).`);
    } else {
      verifiedCriteria.push(`Annual turnover ₹${input.annualTurnoverLakhs}L requires FSSAI State License (Form B) with FSMS plan.`);
    }
  } else if (permit.id === 'karnataka-shops-act') {
    verifiedCriteria.push(`Employee slab (${input.employeeCount} staff) mapped to e-Karmika Karnataka Form A registration.`);
  } else if (permit.id === 'bbmp-trade-license') {
    if (input.premisesType === 'home_office') {
      missingRequirements.push('Commercial or mixed-use zoning verification required: purely residential premises may require municipal exemption.');
    } else {
      verifiedCriteria.push(`Premises occupancy (${input.premisesType === 'rented' ? 'Commercial Lease' : 'Owned Commercial'}) valid for municipal trade licensing.`);
    }
  }

  // Document checklist matching
  const docSet = new Set(input.verifiedDocTypes.map((d) => d.toLowerCase()));
  let matchedMandatoryCount = 0;
  let totalMandatoryCount = 0;

  for (const reqDoc of permit.requiredDocuments) {
    // For general/senior bus pass, bonafide student certificate is not mandatory
    const effectiveMandatory =
      permit.id === 'bmtc-ksrtc-bus-pass' &&
      reqDoc.docTypeId === 'bonafide_cert' &&
      input.busPassCategory &&
      input.busPassCategory !== 'student'
        ? false
        : reqDoc.mandatory;

    if (effectiveMandatory) {
      totalMandatoryCount += 1;
    }

    const isMatched =
      docSet.has(reqDoc.docTypeId.toLowerCase()) ||
      reqDoc.acceptedExamples.some((ex) => docSet.has(ex.toLowerCase()));

    if (isMatched) {
      if (effectiveMandatory) matchedMandatoryCount += 1;
      verifiedCriteria.push(`Document verified: ${reqDoc.label}`);
    } else {
      const prefix = effectiveMandatory ? 'Mandatory document required' : 'Conditional document recommended';
      missingRequirements.push(`${prefix}: ${reqDoc.label} (${reqDoc.acceptedExamples.join(' / ')})`);
    }

    if (reqDoc.docTypeId === 'owner_noc' && input.premisesType === 'rented' && !isMatched) {
      missingRequirements.push('Rented premises check: Signed Property Owner NOC is required along with the rental agreement.');
    }
  }

  let eligibilityStatus: 'eligible' | 'partial' | 'ineligible' = 'partial';
  const hasHardFailure = missingRequirements.some(
    (m) => m.startsWith('Jurisdiction mismatch') || m.startsWith('Income threshold check')
  );

  if ((!isPanIndia && !isKarnataka) || hasHardFailure) {
    eligibilityStatus = 'ineligible';
  } else if (
    matchedMandatoryCount === totalMandatoryCount &&
    missingRequirements.filter((m) => m.startsWith('Mandatory') || m.startsWith('Commercial')).length === 0
  ) {
    eligibilityStatus = 'eligible';
  } else {
    eligibilityStatus = 'partial';
  }

  return {
    permit,
    eligibilityStatus,
    verifiedCriteria,
    missingRequirements,
    matchedMandatoryCount,
    totalMandatoryCount,
  };
}
