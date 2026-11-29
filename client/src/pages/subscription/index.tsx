import { useEffect, useState } from "react";
import { gql, useQuery } from "@apollo/client";
import { useLocation, useNavigate } from "react-router";
import LoginLayout from "../../layouts/login";
import Button from "../../components/button";
import FormField from "../../components/formfiled";
import qrImage from "../../assets/images/qr.jpeg";
import { useConfirmSubscriptionMutation } from "../../graphql/hooks/admin";

const GET_SUBSCRIPTION_OFFER = gql`
  query GetSubscriptionOffer($email: String!) {
    getSubscriptionOffer(email: $email) { plan subscriptionType amount label }
  }
`;
// Businesses registered before plans keep the old price list.
const OLD_OPTIONS = [{ value: "monthly", label: "Monthly (₹1499)" }, { value: "yearly", label: "Yearly (₹9999)" }, { value: "lifetime", label: "Lifetime (₹150000)" }];

const Subscription = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmSubscription] = useConfirmSubscriptionMutation();

  // Login sends unsubscribed admins here with their email.
  const redirectState = (location.state || {}) as { email?: string; rejected?: boolean };

  const [email, setEmail] = useState(redirectState.email || "");
  const [transactionId, setTransactionId] = useState("");
  const [subscriptionType, setSubscriptionType] = useState("monthly");

  // The business's own plan and cycle: the only option it can pay for.
  const [lookup, setLookup] = useState(email.trim());
  useEffect(() => {
    const t = setTimeout(() => setLookup(email.trim()), 400);
    return () => clearTimeout(t);
  }, [email]);
  const validEmail = /^\S+@\S+\.\S+$/.test(lookup);
  const { data: offerData } = useQuery(GET_SUBSCRIPTION_OFFER, { variables: { email: lookup }, skip: !validEmail });
  const offer = offerData?.getSubscriptionOffer;
  // No option until we know whose plan it is.
  const known = validEmail && offerData !== undefined;
  useEffect(() => {
    if (offer?.subscriptionType) setSubscriptionType(offer.subscriptionType);
  }, [offer?.subscriptionType]);
  const options = !known ? [] : offer ? [{ value: offer.subscriptionType, label: offer.label }] : OLD_OPTIONS;

  const [emailError, setEmailError] = useState("");
  const [transactionError, setTransactionError] = useState("");
  const [submitError, setSubmitError] = useState("");

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();

    let isValid = true;
    setEmailError("");
    setTransactionError("");
    setSubmitError("");

    if (!email.trim()) {
      setEmailError("Email is required");
      isValid = false;
    }

    if (!transactionId.trim()) {
      setTransactionError("Transaction ID is required");
      isValid = false;
    }

    if (!isValid) return;

    try {
      await confirmSubscription({
        variables: {
          email,
          transactionId,
          subscriptionType,
        },
      });

      alert("Subscription request submitted! We'll review and approve it shortly.");
      navigate("/login");
    } catch (err: any) {
      setSubmitError(err.message || "Subscription failed. Try again.");
    }
  };

  return (
    <LoginLayout>
      <div className="flex flex-col md:flex-row w-full">
        {/* Left: Form */}
        <div className="flex flex-1 flex-col justify-center px-6">
          <h1 className="text-lg sm:text-xl md:text-2xl font-bold mb-6 text-center">
            Confirm Subscription
          </h1>

          <form onSubmit={handleSubscribe} className="w-full max-w-md mx-auto space-y-6">
            <FormField
              label="Admin Email"
              type="email"
              name="email"
              placeholder="Enter your admin email"
              value={email}
              onChange={(e: any) => {
                setEmail(e.target.value);
                setEmailError("");
              }}
              error={emailError}
            />

            <FormField
              label="Transaction ID"
              type="text"
              name="transactionId"
              placeholder="Enter UPI transaction ID"
              value={transactionId}
              onChange={(e: any) => {
                setTransactionId(e.target.value);
                setTransactionError("");
              }}
              error={transactionError}
            />

            <div className="mb-10">
              <FormField label="Subscription Type" name="subscriptionType" type="select" value={subscriptionType}
                options={options} searchable disabled={!known || !!offer} placeholder={known ? undefined : "Enter your admin email first"}
                onChange={(e: any) => e.target.value && setSubscriptionType(e.target.value)} />
            </div>

            <Button
              type="submit"
              variant="outline"
              className="w-full"
              disabled={!email.trim() || !transactionId.trim()}
            >
              Confirm & Activate
            </Button>

            {submitError && (
              <p className="text-sm text-red-600 text-center">{submitError}</p>
            )}
          </form>
        </div>

        {/* Divider */}
        <div className="flex md:flex-col items-center justify-center px-4 my-6 md:my-0">
          <div className="bg-gray-300 w-full md:w-px h-px md:h-40" />
        </div>

        {/* Right: QR Image */}
        <div className="flex flex-col md:flex-1 md:justify-center md:items-center px-6">
          <img
            src={qrImage}
            alt="UPI QR Code"
            className="w-full max-w-md h-auto object-contain"
          />
          <p className="text-center text-gray-600 text-sm mt-2">
            Scan & Pay using any UPI app
          </p>
        </div>
      </div>
    </LoginLayout>
  );
};

export default Subscription;
