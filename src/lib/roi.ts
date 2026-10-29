// The ROI calculator's inputs and defaults. The formulas are added with the calculator.
//
// The defaults reconcile with Northstar's size: 1.2M contacts × 8 min ÷ 1,650 productive
// hours ≈ 97 FTEs of handle time, against ~110 agents (who also do after-call work, etc.).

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
