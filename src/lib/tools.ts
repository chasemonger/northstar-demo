// The "backend actions" Nova can take. Each function looks things up in /data.
// Both responders reach these through tool-executor.ts, so demo mode and live mode
// share one source of truth.
import { members, plans, providers, zipCodes } from "./data";
import { CARE_GAP_CAMPAIGN } from "./outreach";
import type { Address, Member, Plan, PlanId } from "./types";

export function findMember(memberId: string): Member | undefined {
  const normalized = memberId.trim().toUpperCase();
  return members.find((m) => m.memberId === normalized);
}

export function findPlan(planId: PlanId): Plan | undefined {
  return plans.find((p) => p.planId === planId);
}

export function formatAddress(address: Address): string {
  const street = address.line2 ? `${address.line1}, ${address.line2}` : address.line1;
  return `${street}\n${address.city}, ${address.state} ${address.zip}`;
}

// Accepts "04/12/1991", "4-12-1991", or "1991-04-12". Returns YYYY-MM-DD, or null.
export function parseDateOfBirth(text: string): string | null {
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;

  const us = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;

  return null;
}

// Identity check: member ID + date of birth must both match.
export function verifyMember(memberId: string, dateOfBirth: string): Member | null {
  const member = findMember(memberId);
  const dob = parseDateOfBirth(dateOfBirth);
  return member && dob && member.dateOfBirth === dob ? member : null;
}

// Orders a replacement ID card to the address on file.
export function orderIdCard(memberId: string) {
  const member = findMember(memberId);
  if (!member) return null;

  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return {
    confirmationNumber: `IDC-${randomDigits}`,
    mailingAddress: formatAddress(member.mailingAddress),
    estimatedDelivery: "7–10 business days",
  };
}

const PHARMACY_WORDS = /prescription|drug|rx|pharmacy|medication|medicine|refill/i;

// Looks up the member's plan and the services matching what they asked about.
// If nothing matches, returns every covered service so Claude can still answer.
export function getBenefits(memberId: string, service: string) {
  const member = findMember(memberId);
  const plan = member && findPlan(member.planId);
  if (!plan) return null;

  const words = service.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const matched = plan.services.filter((s) =>
    words.some((w) => s.name.toLowerCase().includes(w) || s.id.includes(w)),
  );

  return {
    planName: plan.name,
    monthlyPremium: plan.monthlyPremium,
    deductible: plan.deductible,
    outOfPocketMax: plan.outOfPocketMax,
    services: matched.length > 0 ? matched : plan.services,
    pharmacy: PHARMACY_WORDS.test(service) || matched.length === 0 ? plan.pharmacy : undefined,
    nurseLinePhone: plan.idCard.nurseLinePhone,
  };
}

// The outreach campaign's care gap for this member, plus what their plan covers for it.
// Only reachable after identity verification (see tool-executor.ts).
export function getCareGapDetails(memberId: string) {
  const member = findMember(memberId);
  const gap = member?.careGaps.find((g) => g.id === CARE_GAP_CAMPAIGN.careGapId);
  const plan = member && findPlan(member.planId);
  if (!member || !gap || !plan) return null;

  const service = plan.services.find((s) => s.id === CARE_GAP_CAMPAIGN.serviceId);
  return {
    screening: gap.measure,
    about: gap.description,
    status: gap.status,
    dueDate: gap.dueDate,
    lastCompleted: gap.lastCompleted,
    costOnYourPlan: service?.cost ?? "Unknown — offer to connect to an agent",
    coveredOptions: CARE_GAP_CAMPAIGN.options,
    homeZip: member.mailingAddress.zip,
  };
}

// Straight-line distance in miles between two lat/lng points (haversine formula).
function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
}

export const SPECIALTIES = [
  "Primary Care",
  "Gastroenterology",
  "OB/GYN",
  "Pediatrics",
  "Behavioral Health",
] as const;

// Nearest in-network providers accepting new patients. Filters to the member's
// plan when we know it (i.e. after identity verification).
export function findProviders(specialty: string, zip: string, planId: PlanId | null, limit = 3) {
  const origin = zipCodes.find((z) => z.zip === zip.trim());
  if (!origin) return null;

  return providers
    .filter((p) => p.specialty.toLowerCase() === specialty.trim().toLowerCase())
    .filter((p) => p.acceptingNewPatients)
    .filter((p) => !planId || p.acceptedPlans.includes(planId))
    .map((p) => ({ provider: p, miles: milesBetween(origin, p) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, limit)
    .map(({ provider: p, miles }) => ({
      name: `${p.name}, ${p.credentials}`,
      specialty: p.specialty,
      clinic: p.clinicName,
      address: formatAddress(p.address),
      phone: p.phone,
      distanceMiles: Math.round(miles * 10) / 10,
      languages: p.languages,
    }));
}
