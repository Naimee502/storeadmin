// Plans from the proposal (subscription only; setup is billed separately). Server: utils/subscription.
export const PLAN_OPTIONS = [
  { value: "basic", label: "Basic — ₹999/month · ₹9,990/year" },
  { value: "business", label: "Business — ₹1,499/month · ₹14,990/year" },
  { value: "complete", label: "Complete — ₹1,999/month · ₹19,990/year" },
  { value: "premium", label: "Premium — ₹2,999/month · ₹29,990/year" },
  { value: "lifetime", label: "Lifetime" },
];

export const BILLING_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

export const planName = (plan?: string | null) =>
  PLAN_OPTIONS.find((p) => p.value === plan)?.label.split(" — ")[0] || "-";
