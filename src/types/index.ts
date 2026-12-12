export type UserRole = "Patient" | "Doctor" | "Admin" | "Pharmacist";

export type NavSectionId =
  | "dashboard"
  | "patients"
  | "appointments"
  | "queue"
  | "consultation"
  | "ai-prescription"
  | "ai-report"
  | "lab"
  | "pharmacy"
  | "billing"
  | "followup"
  | "bi"
  | "settings"
  | "profile";

export type IndianPaymentMethod =
  | "UPI"
  | "Google Pay"
  | "PhonePe"
  | "QR Code"
  | "Debit Card"
  | "Credit Card"
  | "Cash";

export interface StaffProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  department: string;
  title: string;
  patientId?: string;
  doctorId?: string;
}

export interface Patient {
  id: string;
  fullName: string;
  age: number;
  dob: string;
  gender: "Female" | "Male" | "Other";
  countryCode?: string;
  phone: string;
  email: string;
  houseNo?: string;
  area?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  address: string;
  bloodGroup: string;
  medicalConditions: string;
  emergencyContact: string;
  medicalHistory: string;
  registeredAt: string;
}

export interface Doctor {
  id: string;
  name: string;
  department: string;
  specialty: string;
  phone: string;
  availabilityDays: string[];
  slots: string[];
  consultationFee: number;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  timeSlot: string;
  reason: string;
  status: "Confirmed" | "Rescheduled" | "Completed" | "Cancelled";
  reminderSent?: boolean;
  reminderSentAt?: string;
  queueToken?: string;
  consultationId?: string;
  createdAt: string;
}

export interface QueueItem {
  id: string;
  tokenNumber: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  appointmentId?: string;
  status: "Waiting" | "In Consultation" | "Completed";
  estimatedWaitMins: number | null;
  waitBasis?: string;
  checkedInAt: string;
  startedAt?: string;
  completedAt?: string;
  durationMins?: number;
}

export interface PrescribedMedicine {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface ConsultationRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId?: string;
  doctorName: string;
  appointmentId?: string;
  symptoms: string;
  examinationNotes: string;
  diagnosis: string;
  treatmentDetails: string;
  prescription: PrescribedMedicine[];
  followUpDate?: string;
  followUpReason?: string;
  pharmacyStatus?: "Pending Verification" | "Verified" | "Dispensed";
  verifiedBy?: string;
  billedInvoiceId?: string;
  createdAt: string;
}

export interface DemoExtractedMedicine {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  clarity: "Clear" | "Unclear";
  note?: string;
}

export interface DemoPrescriptionResult {
  id: string;
  fileName: string;
  patientId?: string;
  patientName: string;
  doctorName: string;
  simulatedOcrText: string;
  unclearHighlights: string[];
  medicines: DemoExtractedMedicine[];
  pharmacistVerified: boolean;
  verifiedBy?: string;
  verifiedByRole?: "Doctor" | "Pharmacist";
  verifiedAt?: string;
  source?: "gemini-ai" | "sample";
  createdAt: string;
}

export interface DemoReportParameter {
  testName: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: "Normal" | "High" | "Low" | "Unspecified";
  plainExplanation: string;
  plainExplanationTe?: string;
}

export interface DemoMedicalReportResult {
  id: string;
  fileName: string;
  patientId?: string;
  reportTitle: string;
  language?: "English" | "Telugu" | "Bilingual";
  summary: string;
  summaryTe?: string;
  disclaimer?: string;
  parameters: DemoReportParameter[];
  source?: "gemini-ai" | "sample";
  createdAt: string;
}

export interface LabTestRequest {
  id: string;
  patientId: string;
  patientName: string;
  testName: string;
  orderedBy: string;
  priority: "Routine" | "Urgent";
  status: "Requested" | "Sample Collected" | "Completed";
  reportSummary?: string;
  reportFileName?: string;
  consultationId?: string;
  billedInvoiceId?: string;
  charge: number;
  requestedAt: string;
  uploadedAt?: string;
}

export interface PharmacyItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  reorderThreshold: number;
  unitPrice: number;
  expiryDate: string;
  batchNumber: string;
  lastDispensedTo?: string;
  verifiedBy?: string;
}

export interface PharmacyDispenseRecord {
  id: string;
  patientId: string;
  patientName: string;
  pharmacyItemId: string;
  medicineName: string;
  quantityDispensed: number;
  unitPrice: number;
  totalCharge: number;
  dispensedBy: string;
  verifiedBy: string;
  consultationId?: string;
  billedInvoiceId?: string;
  dispensedAt: string;
}

export interface BillingInvoice {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  consultationCharge: number;
  labCharge: number;
  medicineCharge: number;
  discountAmount?: number;
  totalAmount: number;
  paymentMethod: IndianPaymentMethod;
  paymentStatus: "Paid" | "Pending" | "Failed";
  transactionRef?: string;
  linkedConsultationIds?: string[];
  linkedLabIds?: string[];
  linkedDispenseIds?: string[];
  issuedAt: string;
  paidAt?: string;
  notes?: string;
}

export interface FollowUpRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  nextVisitDate: string;
  reason: string;
  status: "Scheduled" | "Reminder Sent" | "Completed";
  consultationId?: string;
  appointmentId?: string;
  reminderSentAt?: string;
  feedback?: string;
  rating?: number;
}

export interface HospitalActivity {
  id: string;
  type:
    | "patient_registered"
    | "appointment_booked"
    | "consultation_completed"
    | "prescription_analysed"
    | "lab_uploaded"
    | "pharmacy_dispensed"
    | "payment_updated";
  title: string;
  description: string;
  timestamp: string;
}

export interface HospitalNotification {
  id: string;
  title: string;
  detail: string;
  category: "Queue" | "Lab" | "Pharmacy" | "Follow-up" | "Appointment" | "Billing";
  read: boolean;
  timestamp: string;
  patientId?: string;
}

export interface MediAssistState {
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  queue: QueueItem[];
  consultations: ConsultationRecord[];
  prescriptionDemos: DemoPrescriptionResult[];
  reportDemos: DemoMedicalReportResult[];
  labTests: LabTestRequest[];
  pharmacy: PharmacyItem[];
  dispenseLogs: PharmacyDispenseRecord[];
  billing: BillingInvoice[];
  followUps: FollowUpRecord[];
  activities: HospitalActivity[];
  notifications: HospitalNotification[];
}

export type AssistantLanguagePreference = "Auto" | "English" | "Telugu";

export interface AssistantHistoryTurn {
  sender: "user" | "assistant";
  text: string;
  language?: "en" | "te";
}

export interface AssistantApiResponse {
  reply: string;
  speechText: string;
  detectedLanguage: "en" | "te";
  suggestedModule: NavSectionId | null;
  requiresDoctorNotice: boolean;
}

