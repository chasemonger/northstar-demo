// Builds the member snapshot for the agent desktop, from /data on the server.
// Only for verified members — the agent desktop shows nothing for unverified ones.
import { plans, providers } from "../data";
import { findMember, findPlan, formatAddress } from "../tools";
import type { MemberSnapshot } from "./types";

function ageOn(dateOfBirth: string, today = new Date()): number {
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - dob.getFullYear();
  const hadBirthday =
    today.getMonth() > dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() >= dob.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}

export function buildSnapshot(memberId: string): MemberSnapshot | null {
  const member = findMember(memberId);
  if (!member) return null;
  const plan = findPlan(member.planId);
  const pcp = providers.find((p) => p.providerId === member.pcpProviderId);

  return {
    memberId: member.memberId,
    name: `${member.firstName} ${member.lastName}`,
    age: ageOn(member.dateOfBirth),
    planName: plan?.name ?? "Unknown plan",
    planType: plan?.type ?? "",
    memberSince: member.coverageStart,
    phone: member.phone,
    mailingAddress: formatAddress(member.mailingAddress),
    primaryCare: pcp ? { name: `${pcp.name}, ${pcp.credentials}`, clinic: pcp.clinicName, phone: pcp.phone } : null,
    careGaps: member.careGaps
      .filter((g) => g.status !== "closed")
      .map((g) => ({ measure: g.measure, status: g.status, dueDate: g.dueDate })),
    nurseLinePhone: plan?.idCard.nurseLinePhone ?? plans[0].idCard.nurseLinePhone,
  };
}

// The nurse line is the same for every plan; used when the member isn't verified.
export const DEFAULT_NURSE_LINE = plans[0].idCard.nurseLinePhone;
