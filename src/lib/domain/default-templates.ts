export interface DefaultTemplateItem {
  labelEn: string;
  labelHi: string;
  hintEn: string;
  hintHi: string;
  required: boolean;
}

export interface DefaultTemplate {
  name: string;
  items: DefaultTemplateItem[];
}

/**
 * Mirrors the seed_default_templates_for_firm() SQL RPC in migrations/.
 * Keep both in sync if default checklists change.
 */
export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  {
    name: "ITR — Salaried",
    items: [
      {
        labelEn: "Form 16 (Part A & B)",
        labelHi: "फॉर्म 16 (भाग A और B)",
        hintEn: "Upload from all employers for the FY",
        hintHi: "वित्तीय वर्ष के सभी नियोक्ताओं से प्राप्त फॉर्म 16 अपलोड करें",
        required: true,
      },
      {
        labelEn: "PAN Card",
        labelHi: "पैन कार्ड",
        hintEn: "Clear front photo or PDF",
        hintHi: "सामने की साफ फोटो या PDF",
        required: true,
      },
      {
        labelEn: "Masked Aadhaar Card",
        labelHi: "मास्क्ड आधार कार्ड",
        hintEn: "Only if needed; mask first 8 digits before uploading",
        hintHi: "केवल आवश्यक होने पर; अपलोड से पहले पहले 8 अंक छुपाएं",
        required: false,
      },
      {
        labelEn: "Bank Statement (Full FY)",
        labelHi: "बैंक स्टेटमेंट (पूरे वित्तीय वर्ष का)",
        hintEn: "All active savings accounts",
        hintHi: "सभी सक्रिय बचत खातों का स्टेटमेंट",
        required: true,
      },
      {
        labelEn: "Form 26AS / AIS Summary",
        labelHi: "फॉर्म 26AS / AIS सारांश",
        hintEn: "PDF export from Income Tax portal",
        hintHi: "आयकर पोर्टल से डाउनलोड की गई PDF",
        required: false,
      },
      {
        labelEn: "Interest Certificates (FD / RD / Savings)",
        labelHi: "ब्याज प्रमाणपत्र (FD / RD / बचत)",
        hintEn: "If total interest exceeds ₹10,000",
        hintHi: "यदि कुल ब्याज ₹10,000 से अधिक हो",
        required: false,
      },
      {
        labelEn: "Tax-Saving Proofs (80C / 80D / Home Loan)",
        labelHi: "टैक्स बचत प्रमाण (80C / 80D / होम लोन)",
        hintEn: "LIC, PPF, ELSS, health insurance, loan interest",
        hintHi: "LIC, PPF, ELSS, स्वास्थ्य बीमा, होम लोन ब्याज",
        required: false,
      },
      {
        labelEn: "Capital Gains Statement",
        labelHi: "कैपिटल गेन स्टेटमेंट",
        hintEn: "Stocks, mutual funds, or property sold during FY",
        hintHi: "वित्तीय वर्ष में बेचे गए शेयर, म्यूचुअल फंड या संपत्ति",
        required: false,
      },
    ],
  },
  {
    name: "GST — Monthly / Quarterly Return (GSTR-1 / 3B)",
    items: [
      {
        labelEn: "Sales Invoices (B2B & B2C)",
        labelHi: "बिक्री बिल (B2B और B2C)",
        hintEn: "PDF/photo or summary export for the period",
        hintHi: "इस अवधि के PDF/फोटो या सारांश बिल",
        required: true,
      },
      {
        labelEn: "Purchase Invoices (for ITC)",
        labelHi: "खरीद बिल (ITC के लिए)",
        hintEn: "Ensure supplier GSTIN is clearly visible",
        hintHi: "सुनिश्चित करें कि सप्लायर का GSTIN साफ दिखाई दे",
        required: true,
      },
      {
        labelEn: "Credit & Debit Notes",
        labelHi: "क्रेडिट और डेबिट नोट",
        hintEn: "If issued or received in this period",
        hintHi: "यदि इस अवधि में जारी या प्राप्त हुए हों",
        required: false,
      },
      {
        labelEn: "Bank Statement for the Period",
        labelHi: "इस अवधि का बैंक स्टेटमेंट",
        hintEn: "Current account used for business",
        hintHi: "व्यवसाय के लिए उपयोग किया जाने वाला चालू खाता",
        required: true,
      },
      {
        labelEn: "Previous Period GST Return / Challan",
        labelHi: "पिछली अवधि का GST रिटर्न / चालान",
        hintEn: "Helpful if filing with a new consultant",
        hintHi: "नए कंसल्टेंट के साथ फाइलिंग में सहायक",
        required: false,
      },
      {
        labelEn: "RCM / Expense Bills (Rent, Freight, etc.)",
        labelHi: "RCM / खर्च के बिल (किराया, भाड़ा आदि)",
        hintEn: "Unregistered vendor expenses if applicable",
        hintHi: "लागू होने पर अपंजीकृत वेंडर के खर्च के बिल",
        required: false,
      },
    ],
  },
];
