// Typed access to the synthetic JSON data. Import from here (rather than the raw
// JSON files) so the rest of the app gets autocomplete and type checking.
import membersJson from "../../data/members.json";
import benefitsJson from "../../data/benefits.json";
import providersJson from "../../data/providers.json";
import zipCodesJson from "../../data/zip-codes.json";
import type { Member, Plan, Provider, ZipCode } from "./types";

export const members = membersJson as Member[];
export const plans = benefitsJson as Plan[];
export const providers = providersJson as Provider[];
export const zipCodes = zipCodesJson as ZipCode[];
