export type UploadLang = "en" | "hi";

export interface UploadCopy {
  pageTitle: string;
  duePrefix: string;
  consentHeading: string;
  consentBody: (firmName: string, retentionDays: number) => string;
  consentAadhaarNote: string;
  consentAccept: string;
  requiredBadge: string;
  optionalBadge: string;
  statusPending: string;
  statusUploaded: string;
  statusApproved: string;
  statusRejected: string;
  filesUploaded: (count: number) => string;
  rejectionReasonLabel: string;
  uploadButton: string;
  uploadMoreButton: string;
  reuploadButton: string;
  retryButton: string;
  uploadingLabel: string;
  uploadSuccess: string;
  allDoneHeading: string;
  allDoneBody: string;
  invalidTypeError: string;
  tooLargeError: string;
  genericUploadError: string;
  allowedTypesHint: string;
  invalidLinkTitle: string;
  invalidLinkBody: string;
  langToggleEn: string;
  langToggleHi: string;
  privacyFooter: string;
}

export const UPLOAD_COPY: Record<UploadLang, UploadCopy> = {
  en: {
    pageTitle: "Secure Document Upload",
    duePrefix: "Due date:",
    consentHeading: "Privacy & Consent Notice",
    consentBody: (firmName, retentionDays) =>
      `Files you upload are sent privately and encrypted directly to ${firmName} solely to prepare your tax and compliance filings. Uploaded files are automatically deleted ${retentionDays} days after the request is completed (or after link expiry if incomplete).`,
    consentAadhaarNote:
      "If Aadhaar is requested, prefer uploading a masked copy (hide the first 8 digits).",
    consentAccept: "I understand and agree to share these documents.",
    requiredBadge: "Required",
    optionalBadge: "Optional",
    statusPending: "Pending",
    statusUploaded: "Uploaded · Under review",
    statusApproved: "Approved",
    statusRejected: "Needs re-upload",
    filesUploaded: (count) =>
      count === 1 ? "1 file uploaded" : `${count} files uploaded`,
    rejectionReasonLabel: "Reason from firm:",
    uploadButton: "Take photo / Choose file",
    uploadMoreButton: "Add another file",
    reuploadButton: "Re-upload file",
    retryButton: "Retry",
    uploadingLabel: "Uploading...",
    uploadSuccess: "File uploaded securely.",
    allDoneHeading: "All required documents received",
    allDoneBody:
      "Thank you. The firm will review your uploads and contact you if anything else is needed.",
    invalidTypeError: "Only PDF, JPG, or PNG files are allowed.",
    tooLargeError: "File is larger than 10 MB. Please choose a smaller file.",
    genericUploadError: "Upload failed. Check your connection and tap Retry.",
    allowedTypesHint: "PDF, JPG, or PNG · Max 10 MB per file · Multiple files allowed",
    invalidLinkTitle: "Link unavailable",
    invalidLinkBody:
      "This upload link is invalid, expired, or has been replaced by a newer link. Please ask your CA or tax consultant for a fresh link on WhatsApp.",
    langToggleEn: "English",
    langToggleHi: "हिंदी",
    privacyFooter:
      "For your privacy, previously uploaded filenames and files are never shown on this link.",
  },
  hi: {
    pageTitle: "सुरक्षित दस्तावेज़ अपलोड",
    duePrefix: "अंतिम तिथि:",
    consentHeading: "गोपनीयता और सहमति सूचना",
    consentBody: (firmName, retentionDays) =>
      `आप जो फ़ाइलें अपलोड करते हैं वे एन्क्रिप्टेड रूप से सीधे ${firmName} को केवल आपके टैक्स और अनुपालन कार्य के लिए भेजी जाती हैं। अनुरोध पूरा होने (या लिंक समाप्त होने) के ${retentionDays} दिन बाद फ़ाइलें स्वतः हटा दी जाती हैं।`,
    consentAadhaarNote:
      "यदि आधार मांगा गया है, तो कृपया मास्क्ड कॉपी (पहले 8 अंक छिपाकर) अपलोड करें।",
    consentAccept: "मैं समझता/समझती हूँ और ये दस्तावेज़ साझा करने के लिए सहमत हूँ।",
    requiredBadge: "आवश्यक",
    optionalBadge: "वैकल्पिक",
    statusPending: "बाकी है",
    statusUploaded: "अपलोड हो गया · जांच जारी",
    statusApproved: "स्वीकृत",
    statusRejected: "दोबारा अपलोड करें",
    filesUploaded: (count) => `${count} फ़ाइल अपलोड की गई`,
    rejectionReasonLabel: "फ़र्म का कारण:",
    uploadButton: "फोटो लें / फ़ाइल चुनें",
    uploadMoreButton: "एक और फ़ाइल जोड़ें",
    reuploadButton: "फ़ाइल दोबारा अपलोड करें",
    retryButton: "पुनः प्रयास करें",
    uploadingLabel: "अपलोड हो रहा है...",
    uploadSuccess: "फ़ाइल सुरक्षित रूप से अपलोड हो गई।",
    allDoneHeading: "सभी आवश्यक दस्तावेज़ प्राप्त हो गए हैं",
    allDoneBody:
      "धन्यवाद। फ़र्म आपके दस्तावेज़ों की जांच करेगी और आवश्यकता होने पर आपसे संपर्क करेगी।",
    invalidTypeError: "केवल PDF, JPG या PNG फ़ाइलें स्वीकार की जाती हैं।",
    tooLargeError: "फ़ाइल 10 MB से बड़ी है। कृपया छोटी फ़ाइल चुनें।",
    genericUploadError: "अपलोड विफल रहा। इंटरनेट जांचें और पुनः प्रयास करें।",
    allowedTypesHint: "PDF, JPG या PNG · अधिकतम 10 MB प्रति फ़ाइल · कई फ़ाइलें जोड़ सकते हैं",
    invalidLinkTitle: "लिंक उपलब्ध नहीं है",
    invalidLinkBody:
      "यह अपलोड लिंक अमान्य, समाप्त हो चुका या नए लिंक से बदला जा चुका है। कृपया WhatsApp पर अपने CA या टैक्स कंसल्टेंट से नया लिंक मांगें।",
    langToggleEn: "English",
    langToggleHi: "हिंदी",
    privacyFooter:
      "आपकी गोपनीयता के लिए, पहले से अपलोड की गई फ़ाइलों के नाम या सामग्री इस लिंक पर नहीं दिखाई जाती।",
  },
};
