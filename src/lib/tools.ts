// The "backend actions" Nova can take. Each function looks things up in /data.
// The scripted responder calls these directly today; the Claude responder will expose
// the same functions to Claude as tools, so both modes share one source of truth.
import { members } from "./data";
import type { Address, Member } from "./types";

function findMember(memberId: string): Member | undefined {
  const normalized = memberId.trim().toUpperCase();
  return members.find((m) => m.memberId === normalized);
}

export function formatAddress(address: Address): string {
  const street = address.line2 ? `${address.line1}, ${address.line2}` : address.line1;
  return `${street}\n${address.city}, ${address.state} ${address.zip}`;
}

// Identity check: member ID + date of birth (YYYY-MM-DD) must both match.
export function verifyMember(
  memberId: string,
  dateOfBirth: string,
): { verified: true; memberId: string; firstName: string } | { verified: false } {
  const member = findMember(memberId);
  if (!member || member.dateOfBirth !== dateOfBirth) {
    return { verified: false };
  }
  return { verified: true, memberId: member.memberId, firstName: member.firstName };
}

export function getMailingAddress(memberId: string): Address | null {
  return findMember(memberId)?.mailingAddress ?? null;
}

// Orders a replacement ID card to the address on file.
export function orderIdCard(memberId: string): {
  confirmationNumber: string;
  mailingAddress: Address;
  estimatedDelivery: string;
} | null {
  const member = findMember(memberId);
  if (!member) return null;

  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return {
    confirmationNumber: `IDC-${randomDigits}`,
    mailingAddress: member.mailingAddress,
    estimatedDelivery: "7–10 business days",
  };
}
