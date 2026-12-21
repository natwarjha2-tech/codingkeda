/**
 * Company details used by the /terms, /privacy and /contact pages, the parent
 * consent email and the store listings.
 *
 * EVERY value that starts with "[" must be replaced with the real value before
 * launch (Consumer Protection (E-Commerce) Rules 2020, IT Rules 2021, DPDP Rules
 * 2025, Razorpay and Google Play all require them to be shown).
 */
export const LEGAL = {
  companyName: "CodingKida Private Limited",
  cin: "U85499UW2026PTC257319",
  gstin: "09AAOCC1529R1ZX",
  address: "B-128, First Floor, Sector-2, Noida, Gautam Buddha Nagar, Uttar Pradesh 201301, India",
  supportEmail: "codingkidaiscooking@gmail.com",
  privacyEmail: "codingkidaiscooking@gmail.com",
  phone: "+91 92205 88872",
  /** Grievance Officer (IT Rules 2021) — also the contact for DPDP requests. */
  grievanceOfficer: "Seema Kumari",
  grievanceOfficerTitle: "Director",
  // Registered office is in Noida, district Gautam Buddha Nagar (courts sit there).
  jurisdiction: "Gautam Buddha Nagar (Noida), Uttar Pradesh",
  termsEffective: "19 December 2026",
  privacyEffective: "19 December 2026",
  /** Refund rules shown on /terms#refunds. Common in Indian edtech: 7 days + a usage limit. */
  refundWindowDays: "10",
  refundCondition: "you have watched less than 10% of the course's lessons",
  // Razorpay refunds usually reach the bank in 5-7 working days.
  refundProcessingDays: "7",
  /** How long live-class recordings are kept before they are deleted. */
  recordingRetention: "30 days after the course batch ends",
  site: "https://www.codingkida.com",
} as const;
