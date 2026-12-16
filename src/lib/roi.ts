// The ROI calculator: inputs, defaults, and the formulas. Pure math, no UI, so every
// number on the dashboard can be traced back to these few lines.
//
// The defaults reconcile with Northstar's size: 1.2M contacts × 8 min ÷ 1,650 productive
// hours ≈ 97 FTEs of handle time, against ~110 agents (who also do after-call work, etc.).
// With ~600K members, that volume is about 2 contacts per member a year.

export interface RoiInputs {
  annualContacts: number;
  routinePercent: number; // % of contacts that are routine (ID cards, benefits, refills…)
  containmentPercent: number; // % of routine contacts Nova resolves without a human
  costPerContact: number; // fully loaded cost of an agent-handled contact, $
  handleMinutes: number; // average handle time of an agent-handled contact
  aiCostPerConversation: number; // $ per conversation Nova handles (contained or not)
  productiveHoursPerFte: number; // paid hours minus shrinkage (breaks, training, off-phone)
}

export const DEFAULT_ROI_INPUTS: RoiInputs = {
  annualContacts: 1_200_000,
  routinePercent: 45,
  containmentPercent: 60,
  costPerContact: 7,
  handleMinutes: 8,
  aiCostPerConversation: 0.05,
  productiveHoursPerFte: 1_650, // 2,080 paid hours less ~20% shrinkage
};

export const CURRENT_AGENTS = 110;

export interface RoiResult {
  routineContacts: number;
  containedContacts: number;
  grossSavings: number;
  aiCost: number;
  netSavings: number;
  agentHoursFreed: number;
  ftesFreed: number;
  impliedFtes: number; // sanity check: FTEs needed to handle ALL contacts at this handle time
}

export function calculateRoi(i: RoiInputs): RoiResult {
  const routineContacts = i.annualContacts * (i.routinePercent / 100);
  const containedContacts = routineContacts * (i.containmentPercent / 100);
  const grossSavings = containedContacts * i.costPerContact;
  // Nova handles every routine contact, including the ones it escalates, so AI cost
  // is charged on all of them, not just the contained ones (the conservative choice).
  const aiCost = routineContacts * i.aiCostPerConversation;
  const agentHoursFreed = (containedContacts * i.handleMinutes) / 60;
  const totalHandleHours = (i.annualContacts * i.handleMinutes) / 60;

  return {
    routineContacts,
    containedContacts,
    grossSavings,
    aiCost,
    netSavings: grossSavings - aiCost,
    agentHoursFreed,
    ftesFreed: agentHoursFreed / i.productiveHoursPerFte,
    impliedFtes: totalHandleHours / i.productiveHoursPerFte,
  };
}
