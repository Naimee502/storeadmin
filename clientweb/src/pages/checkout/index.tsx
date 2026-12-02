import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery } from "@apollo/client";
import { CheckCircle2, Wallet, Landmark, Smartphone, Building2, Package, Truck, LogIn, MapPin, Pencil, Gift } from "lucide-react";
import Breadcrumb from "../../components/breadcrumb";
import AddressForm from "../../components/addressform";
import { useCart } from "../../contexts/cart";
import { useTenant } from "../../contexts/tenant";
import { useAuth } from "../../contexts/auth";
import { useBusinessSettings } from "../../contexts/businesssettings";
import { useChargePreview } from "../../hooks/useChargePreview";
import { useDownline } from "../../hooks/useDownline";
import { ADD_SALES_ORDER, ADD_SALES_ORDERS_BY_BRANCH, GET_SALES_ORDERS, GET_ACCOUNT } from "../../graphql/queries/accounts";
import { GET_MY_LOYALTY } from "../../graphql/queries/loyalty";
import { useMyService } from "../../hooks/useMyService";
import { formatPrice } from "../../utils/format";
import { stateOptions } from "../../utils/states";

type PaymentMethod = "cod" | "upi" | "card" | "netbanking" | "party";

const paymentMethods: { id: PaymentMethod; label: string; desc: string; icon: typeof Wallet }[] = [
  { id: "upi", label: "UPI", desc: "Google Pay, PhonePe, Paytm & more", icon: Smartphone },
  { id: "card", label: "Credit / Debit Card", desc: "Visa, Mastercard, RuPay", icon: Wallet },
  { id: "netbanking", label: "Net Banking", desc: "All major Indian banks", icon: Landmark },
  { id: "cod", label: "Cash on Delivery", desc: "Pay when your order arrives", icon: Package },
  { id: "party", label: "Bill to my Party / Business Account", desc: "Credit-cycle billing for approved retailers", icon: Building2 },
];

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { lines, subtotal, clearCart, orderFor, stopOrderFor } = useCart();
  const { codOnly } = useBusinessSettings();
  const { adminid, branchid, displayProductPrice, hideCod, hidePayment, branchWise } = useTenant();
  const { isLoggedIn, account } = useAuth();
  // My Parties → New Order: book in the sub-party's name, deliver to its address.
  const buyerId = orderFor?.id ?? account?.id;
  const { manageDownline } = useDownline();
  const [payment, setPayment] = useState<PaymentMethod>("upi");
  const [placedOrder, setPlacedOrder] = useState<{ billnumber?: string; forName?: string } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingAddress, setEditingAddress] = useState(false);

  const [addSalesOrder] = useMutation(ADD_SALES_ORDER);
  const [addSalesOrdersByBranch] = useMutation(ADD_SALES_ORDERS_BY_BRANCH);

  // A delivery address is required before checking out — same fields the
  // admin panel's Add Account "Address Info" section collects. Guests never
  // reach here (isLoggedIn gate below), so this only runs for a real account.
  const { data: accountData, loading: accountLoading, refetch: refetchAccount } = useQuery(GET_ACCOUNT, {
    variables: { id: buyerId, adminId: adminid },
    skip: !buyerId || !adminid,
  });
  const fullAccount = accountData?.getAccountById;
  const hasAddress = !!(fullAccount?.address && fullAccount?.city && fullAccount?.state && fullAccount?.pincode);

  // Business Settings → "Cash on Delivery only" hides every online method,
  // including party-account billing, and locks the selection to COD.
  // "Hide Cash on Delivery" does the opposite: every method except COD.
  const visibleMethods = codOnly
    ? paymentMethods.filter((m) => m.id === "cod")
    : hideCod
    ? paymentMethods.filter((m) => m.id !== "cod")
    : paymentMethods;

  // "Hide all payment options": no Payment Method section, and the order is
  // booked as cash — exactly what the party app's cart sends.
  useEffect(() => {
    if (codOnly || hidePayment) setPayment("cod");
    else if (hideCod) setPayment((p) => (p === "cod" ? "upi" : p));
  }, [codOnly, hideCod, hidePayment]);

  // Same arithmetic as the POS cart and the app's party checkout — the unit's
  // own rupee discount, not the MRP gap. The old MRP-derived figure was sent
  // to the server as the line discount while the payable total was still the
  // undiscounted rate, so a placed order disagreed with itself.
  const totaldiscount = lines.reduce((sum, l) => sum + (l.discount ?? 0) * l.qty, 0);
  const totalgst = lines.reduce(
    (sum, l) => sum + ((l.price - (l.discount ?? 0)) * l.qty * (l.gst ?? 0)) / 100,
    0
  );

  // Real delivery/handling/COD charges — same Charge Rules module +
  // computeAutoCharges logic the app's party checkout uses, instead of a
  // fake flat delivery fee. Display-only preview; the server computes and
  // applies these itself when the order is created.
  const charges = useChargePreview(subtotal, "party", payment === "cod" ? "cash" : payment);
  // Loyalty points: only the customer's own order, only when the business uses them.
  const myService = useMyService();
  const { data: loyaltyData } = useQuery(GET_MY_LOYALTY, { skip: !isLoggedIn || !!orderFor || !myService.loyalty, fetchPolicy: "cache-and-network" });
  const loyalty = loyaltyData?.getMyLoyalty;
  const [pointsText, setPointsText] = useState("");
  const beforePoints = subtotal - totaldiscount + totalgst;
  const pointValue = loyalty?.rules?.pointValue || 1;
  const maxPoints = loyalty?.rules?.enabled
    ? Math.max(0, Math.min(Math.floor(loyalty.balance || 0), Math.floor(((beforePoints * (loyalty.rules.maxRedeemPercent ?? 100)) / 100) / pointValue)))
    : 0;
  const canRedeem = maxPoints > 0 && maxPoints >= (loyalty?.rules?.minRedeem || 0);
  // The customer picks how many points to use (up to the allowed maximum), as in the admin.
  const minRedeem = loyalty?.rules?.minRedeem || 0;
  const wanted = Math.max(0, Math.min(maxPoints, Math.floor(Number(pointsText) || 0)));
  const belowMin = wanted > 0 && wanted < minRedeem;
  const redeemPoints = canRedeem && !orderFor && !belowMin ? wanted : 0;
  const pointsDiscount = Math.round(redeemPoints * pointValue * 100) / 100;
  const total = beforePoints - pointsDiscount + charges.total;

  const handlePlaceOrder = async () => {
    if (!isLoggedIn || !account) {
      navigate("/login?redirect=/checkout");
      return;
    }
    if (!adminid || !branchid) {
      setError("Store is still loading — please try again in a moment.");
      return;
    }
    if (lines.length === 0) return;
    // Hard safety net — the render gate below normally stops the user before
    // they ever see this button without an address on file, but it can only
    // do that once GET_ACCOUNT has loaded. Re-check here too so a click that
    // lands during that loading window (e.g. right after a fresh
    // registration) can never place an order without a delivery address.
    if (!hasAddress) {
      setEditingAddress(false);
      setError(orderFor ? `Please add ${orderFor.name}'s delivery address before placing the order.` : "Please add your delivery address before placing the order.");
      return;
    }

    setError(null);
    setPlacing(true);
    try {
      const { data } = await (branchWise ? addSalesOrdersByBranch : addSalesOrder)({
        variables: {
          input: {
            adminid,
            branchid,
            ...(branchWise ? { clientRequestId: `web-${account.id}-${Date.now()}` } : {}),
            partyacc: buyerId,
            paymenttype: payment === "cod" ? "cash" : payment,
            billdate: new Date().toISOString().slice(0, 10),
            billtype: "order",
            taxorsupplytype: "regular",
            isservice: false,
            subtotal,
            totaldiscount,
            totalgst,
            totalamount: total - charges.total, // the server adds the charge rules itself
            ...(redeemPoints ? { loyaltyredeempoints: redeemPoints, loyaltydiscount: pointsDiscount } : {}),
            createdby_id: account.id,
            createdby_name: account.name,
            createdby_type: "party",
            productservice: lines.map((l) => ({
              productserviceid: l.productId,
              variantid: l.variantid,
              salesunitid: l.unitid,
              qty: l.qty,
              unitqty: l.unitqty ?? l.qty,
              rate: l.price,
              discount: l.discount ?? 0,
              amount: (l.price - (l.discount ?? 0)) * l.qty,
              gst: l.gst ?? 0,
            })),
          },
        },
        refetchQueries: [
          { query: GET_SALES_ORDERS, variables: { adminid, partyacc: account.id, includeDownline: manageDownline } },
          ...(redeemPoints ? ["GetMyLoyalty", "GetMyServiceSummary"] : []),
        ],
      });
      const placed: any[] = branchWise ? (data as any)?.addSalesOrdersByBranch || [] : [(data as any)?.addSalesOrder].filter(Boolean);
      setPlacedOrder({ billnumber: placed.map((o: any) => o.billnumber).join(", #"), forName: orderFor?.name });
      clearCart();
      if (orderFor) stopOrderFor();
    } catch (err: any) {
      setError(err?.message || "Failed to place order. Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center sm:px-6">
        <CheckCircle2 className="h-16 w-16 text-brand-600" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Order placed successfully!</h1>
        <p className="mt-2 text-sm text-slate-500">
          {placedOrder.forName ? <>Order for <b>{placedOrder.forName}</b>{" "}</> : <>Your order{" "}</>}
          {placedOrder.billnumber && <span className="font-semibold text-ink-900">#{placedOrder.billnumber}</span>} has
          been received and is pending confirmation. You'll get updates as it's confirmed and dispatched.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={placedOrder.forName ? "/account?tab=parties" : "/account?tab=orders"} className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
            {placedOrder.forName ? "Back to My Parties" : "View My Orders"}
          </Link>
          <Link to="/shop" className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-slate-50">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div>
        <Breadcrumb items={[{ label: "Cart", to: "/cart" }, { label: "Checkout" }]} />
        <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center sm:px-6">
          <LogIn className="h-14 w-14 text-slate-300" />
          <h1 className="mt-4 text-xl font-bold text-ink-900">Please login to continue</h1>
          <p className="mt-1 text-sm text-slate-500">
            You need to be logged in with your registered account to place an order.
          </p>
          <Link
            to="/login?redirect=/checkout"
            className="mt-6 rounded-lg bg-brand-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
          >
            Login to Checkout
          </Link>
        </div>
      </div>
    );
  }

  // Still waiting on GET_ACCOUNT (e.g. the split-second right after a fresh
  // registration + redirect here) — don't render the full checkout form yet.
  // Otherwise the "Place Order" button would be live during a window where
  // we don't yet know whether an address is on file.
  if (accountLoading && !fullAccount) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center text-sm text-slate-400">Loading your account…</div>
    );
  }

  // No delivery address on file yet — collect one before anything else,
  // same Address/City/State/Pincode fields the admin panel's Add Account
  // page uses. Waits for the account to actually load first so this doesn't
  // flash before we know either way.
  if (fullAccount && !hasAddress && !editingAddress) {
    return (
      <div>
        <Breadcrumb items={[{ label: "Cart", to: "/cart" }, { label: "Checkout" }]} />
        <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
          <div className="mb-6 text-center">
            <MapPin className="mx-auto h-10 w-10 text-brand-600" />
            <h1 className="mt-3 text-xl font-bold text-ink-900">Add a delivery address</h1>
            <p className="mt-1 text-sm text-slate-500">We need this to deliver your order — you'll only have to do this once.</p>
          </div>
          <div className="rounded-2xl border border-slate-100 p-5">
            <AddressForm
              accountId={account!.id}
              name={fullAccount.name}
              accountGroupId={fullAccount.accountgroupid?.id}
              submitLabel="Save & Continue"
              onSaved={() => refetchAccount()}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Breadcrumb items={[{ label: "Cart", to: "/cart" }, { label: "Checkout" }]} />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 text-2xl font-bold text-ink-900 sm:text-3xl">Checkout</h1>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handlePlaceOrder();
          }}
          className="grid gap-8 lg:grid-cols-[1fr_360px]"
        >
          <div className="space-y-6">
            {/* Account */}
            <div className="rounded-2xl border border-slate-100 p-5">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-base font-bold text-ink-900">Delivering to</h2>
                {hasAddress && !editingAddress && (
                  <button
                    type="button"
                    onClick={() => setEditingAddress(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                )}
              </div>
              <p className="text-sm text-ink-900">{account?.name}</p>
              <p className="text-sm text-slate-500">+91 {account?.mobile}</p>

              {editingAddress ? (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <AddressForm
                    accountId={account!.id}
                    name={fullAccount?.name || account!.name}
                    accountGroupId={fullAccount?.accountgroupid?.id}
                    initial={fullAccount}
                    submitLabel="Save Address"
                    onSaved={() => {
                      setEditingAddress(false);
                      refetchAccount();
                    }}
                  />
                </div>
              ) : (
                hasAddress && (
                  <p className="mt-2 flex items-start gap-1.5 border-t border-slate-100 pt-2.5 text-sm text-slate-600">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    {[fullAccount?.address, fullAccount?.city, fullAccount?.state && stateOptions.find((s) => s.value === fullAccount.state)?.label, fullAccount?.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                )
              )}
            </div>

            {/* Payment */}
            {!hidePayment && (
            <div className="rounded-2xl border border-slate-100 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-ink-900">
                <Wallet className="h-4.5 w-4.5 text-brand-600" /> Payment Method
              </h2>
              {codOnly && (
                <div className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-700">
                  <Truck className="h-4 w-4" /> This store accepts Cash on Delivery only — set in Business Settings.
                </div>
              )}
              <div className="space-y-2.5">
                {visibleMethods.map(({ id, label, desc, icon: Icon }) => (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition ${
                      payment === id ? "border-brand-600 bg-brand-50" : "border-slate-200 hover:border-brand-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={payment === id}
                      onChange={() => setPayment(id)}
                      className="h-4 w-4 text-brand-600 focus:ring-brand-500"
                    />
                    <Icon className="h-5 w-5 text-ink-700" />
                    <div>
                      <p className="text-sm font-semibold text-ink-900">{label}</p>
                      <p className="text-xs text-slate-500">{desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            )}
          </div>

          {/* Order summary */}
          <div className="h-fit space-y-4">
            <div className="rounded-2xl border border-slate-100 p-5">
              <h2 className="mb-4 text-base font-bold text-ink-900">Order Summary</h2>
              <div className="mb-4 max-h-56 space-y-3 overflow-y-auto">
                {lines.map((line) => {
                  // Rehydrated-from-localStorage lines have no icon (see CartLine).
                  const Icon = line.icon ?? Package;
                  return (
                    <div key={line.lineId} className="flex items-center gap-3">
                      {line.imageurl ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white p-1">
                          <img src={line.imageurl} alt={line.name} onError={(e) => { e.currentTarget.style.display = "none"; }} className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg"
                          style={{ background: `linear-gradient(135deg, ${line.from}, ${line.to})` }}
                        >
                          <Icon className="h-6 w-6 text-ink-800/70" />
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="line-clamp-1 text-sm font-medium text-ink-900">{line.name}</p>
                        <p className="text-xs text-slate-500">
                          {line.unit} × {line.qty}
                        </p>
                      </div>
                      {displayProductPrice && (
                        <p className="text-sm font-semibold text-ink-900">
                          {formatPrice((line.price - (line.discount ?? 0)) * line.qty)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {displayProductPrice && (
                <>
                  <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span>{formatPrice(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Total Discount</span>
                      <span className={totaldiscount > 0 ? "text-brand-600" : ""}>
                        {totaldiscount > 0 ? `−${formatPrice(totaldiscount)}` : formatPrice(0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>GST</span>
                      <span>{formatPrice(totalgst)}</span>
                    </div>
                    {charges.lines.map((c) => (
                      <div key={c.ruleId} className="flex justify-between text-slate-600">
                        <span>{c.name}</span>
                        <span>{formatPrice(c.totalamount)}</span>
                      </div>
                    ))}
                  </div>
                  {loyalty?.rules?.enabled && !orderFor && (loyalty.balance || 0) > 0 && (
                    <div className={`mt-3 rounded-lg border p-3 text-sm ${canRedeem ? "border-brand-200 bg-brand-50" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                      <div className="flex items-center gap-2">
                        <Gift className="h-4 w-4 shrink-0 text-brand-700" />
                        <span className="flex-1 font-semibold text-ink-900">Loyalty points</span>
                        <span className="text-xs text-slate-500">Balance {loyalty.balance}</span>
                      </div>
                      {canRedeem ? (
                        <>
                          <div className="mt-2 flex items-center gap-2">
                            <input type="number" min={0} max={maxPoints} inputMode="numeric" value={pointsText} placeholder={`0 – ${maxPoints}`}
                              onChange={(e) => setPointsText(e.target.value.replace(/[^0-9]/g, ""))}
                              className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-ink-900" />
                            <button type="button" onClick={() => setPointsText(redeemPoints ? "" : String(maxPoints))}
                              className="h-9 shrink-0 rounded-md border border-brand-300 bg-white px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                              {redeemPoints ? "Clear" : "Use Max"}
                            </button>
                          </div>
                          <span className={`mt-1.5 block text-xs ${belowMin ? "text-rose-600" : "text-slate-500"}`}>
                            {belowMin ? `Use at least ${minRedeem} points.` : `Up to ${maxPoints} points on this order · 1 point = ${formatPrice(pointValue)}`}
                          </span>
                        </>
                      ) : (
                        <span className="mt-1 block text-xs text-slate-500">At least {minRedeem} points are needed to use them.</span>
                      )}
                    </div>
                  )}
                  {pointsDiscount > 0 && (
                    <div className="mt-2 flex justify-between text-sm text-slate-600">
                      <span>Points ({redeemPoints})</span>
                      <span className="text-brand-600">−{formatPrice(pointsDiscount)}</span>
                    </div>
                  )}
                  <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-base font-bold text-ink-900">
                    <span>Total</span>
                    <span>{formatPrice(total)}</span>
                  </div>
                </>
              )}
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">{error}</div>
            )}

            <button
              type="submit"
              disabled={lines.length === 0 || placing}
              className="w-full rounded-lg bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {placing ? "Placing Order…" : "Place Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
