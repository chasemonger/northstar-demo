// Shapes of the synthetic data in /data. All data is fictional.

export type PlanId = "medicaid-care" | "silver-70";

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
}

// A "care gap" is a recommended preventive service the member hasn't had yet
// (e.g. a cancer screening). Used for the proactive outreach flow.
export interface CareGap {
  id: string;
  measure: string;
  description: string;
  status: "overdue" | "due-soon" | "closed";
  dueDate: string; // YYYY-MM-DD
  lastCompleted: string | null; // YYYY-MM-DD, or null if never
  recommendedSpecialties: string[];
}

export interface Member {
  memberId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string; // YYYY-MM-DD — used with memberId to verify identity
  phone: string;
  preferredLanguage: string;
  planId: PlanId;
  coverageStart: string; // YYYY-MM-DD
  mailingAddress: Address;
  pcpProviderId: string | null;
  careGaps: CareGap[];
}

export interface CoveredService {
  id: string;
  name: string;
  cost: string; // plain-language cost, e.g. "$0 copay" or "$40 copay after deductible"
  notes?: string;
  priorAuthRequired: boolean;
}

export interface Plan {
  planId: PlanId;
  name: string;
  type: "Medicaid" | "ACA Marketplace";
  metalTier: string | null;
  planYear: number;
  monthlyPremium: string;
  deductible: string;
  outOfPocketMax: string;
  services: CoveredService[];
  pharmacy: { tier: string; cost: string }[];
  extras: string[];
  idCard: {
    groupNumber: string;
    rxBin: string;
    rxPcn: string;
    rxGroup: string;
    memberServicesPhone: string;
    nurseLinePhone: string;
  };
}

export interface Provider {
  providerId: string;
  name: string;
  credentials: string;
  specialty: string;
  clinicName: string;
  address: Address;
  lat: number;
  lng: number;
  phone: string;
  acceptedPlans: PlanId[];
  acceptingNewPatients: boolean;
  languages: string[];
}

export interface ZipCode {
  zip: string;
  city: string;
  lat: number;
  lng: number;
}
