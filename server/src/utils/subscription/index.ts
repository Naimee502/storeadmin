import { ApolloError } from "apollo-server-express";
import { Admin } from "../../models/admin";

// Plans from the proposal: one-time setup is billed separately, so only the subscription is here.
export const PLANS: Record<string, { label: string; monthly: number; yearly: number }> = {
  basic: { label: "Basic", monthly: 999, yearly: 9990 },
  business: { label: "Business", monthly: 1499, yearly: 14990 },
  complete: { label: "Complete", monthly: 1999, yearly: 19990 },
  premium: { label: "Premium", monthly: 2999, yearly: 29990 },
};
export const PLAN_IDS = [...Object.keys(PLANS), "lifetime"];

/** Monthly / yearly plan past its end date; Lifetime and old records without a date never end. */
export const subscriptionEnded = (a: any): boolean =>
  !!a && a.subscriptionType !== "lifetime" && a.plan !== "lifetime" && !!a.subscriptionEnd && new Date(a.subscriptionEnd).getTime() <= Date.now();

/** The one option the subscription page shows: the plan and cycle the owner gave this business. */
export const offerOf = (a: any) => {
  const p = PLANS[a?.plan];
  if (!p) return null;
  const type = a.subscriptionType === "yearly" ? "yearly" : "monthly";
  const amount = p[type];
  return { plan: a.plan, subscriptionType: type, amount, label: `${p.label} - ${type === "yearly" ? "Yearly" : "Monthly"} (₹${amount.toLocaleString("en-IN")})` };
};

const cache = new Map<string, { ended: boolean; at: number }>();
const TTL_MS = 60_000;
export const forgetSubscription = (adminid: any) => cache.delete(String(adminid || ""));

/** Every signed-in back-office request: a business whose subscription has ended is sent back to log in. */
export const assertSubscriptionActive = async (adminid: any) => {
  const key = String(adminid || "");
  if (!key) return;
  let hit = cache.get(key);
  if (!hit || Date.now() - hit.at > TTL_MS) {
    const a: any = await Admin.findById(key).select("plan subscriptionType subscriptionEnd").lean();
    hit = { ended: subscriptionEnded(a), at: Date.now() };
    if (cache.size > 5000) cache.clear();
    cache.set(key, hit);
  }
  if (hit.ended) throw new ApolloError("Your subscription has ended. Please renew to continue.", "SUBSCRIPTION_EXPIRED");
};
