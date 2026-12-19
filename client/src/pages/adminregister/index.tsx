import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useMutation } from "@apollo/client";
import { EDIT_PLATFORM_LEAD } from "../../graphql/mutations/platformlead";
import LoginLayout from "../../layouts/login";
import FormField from "../../components/formfiled";
import Button from "../../components/button";
import registerImage from "../../assets/images/login.jpg";
import { useCreateAdminMutation } from "../../graphql/hooks/admin";
import { ADMIN_REGISTER_MODULES, isOptIn } from "../../config/modules";
import { BUSINESS_TYPE_OPTIONS, kindOptions, profileForType, profileModules, withKind } from "../../config/profiles";
import { BILLING_OPTIONS, PLAN_OPTIONS } from "../../config/plans";

const AdminRegister = () => {
  const navigate = useNavigate();
  const [createAdmin] = useCreateAdminMutation();
  const [editLead] = useMutation(EDIT_PLATFORM_LEAD);
  // Opened from Leads → Convert to Client: start from the lead's details.
  const lead: any = (useLocation().state as any)?.lead || null;

  const [name, setName] = useState(lead?.name || "");
  const [email, setEmail] = useState(lead?.email || "");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState(lead?.company || "");
  const [mobile, setMobile] = useState(lead?.mobile || "");
  const [address, setAddress] = useState(lead ? [lead.city, lead.state].filter(Boolean).join(", ") : "");
  const [gstin, setGstin] = useState("");
  const [noOfBranches, setNoOfBranches] = useState<number>(1);
  const [subscription, setSubscription] = useState("monthly");
  const [businesstype, setBusinesstype] = useState(lead?.businesstype || "retail");
  const [businesskind, setBusinesskind] = useState("");
  const [plan, setPlan] = useState("");

  // Type + kind decide the starting modules, form fields and starter masters (Other starts with the core ones).
  const allModules = ADMIN_REGISTER_MODULES.map((m) => m.id).filter((id) => !isOptIn(id));
  const preset = withKind(profileForType(businesstype), businesskind);

  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [nameError, setNameError] = useState("");
  const [companyNameError, setCompanyNameError] = useState("");
  const [mobileError, setMobileError] = useState("");
  const [submitError, setSubmitError] = useState("");

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    let isValid = true;
    setSubmitError("");

    if (!companyName.trim()) {
      setCompanyNameError("Company name is required");
      isValid = false;
    } else {
      setCompanyNameError("");
    }

    if (!mobile.trim()) {
      setMobileError("Mobile number is required");
      isValid = false;
    } else {
      setMobileError("");
    }

    if (!name.trim()) {
      setNameError("Name is required");
      isValid = false;
    } else {
      setNameError("");
    }

    if (!email.trim()) {
      setEmailError("Email is required");
      isValid = false;
    } else {
      setEmailError("");
    }

    if (!password.trim()) {
      setPasswordError("Password is required");
      isValid = false;
    } else {
      setPasswordError("");
    }

    if (!plan) {
      setSubmitError("Pick the plan.");
      isValid = false;
    }

    if (!isValid) return;

    try {
      const { data: created } = await createAdmin({
        variables: {
          input: {
            name,
            email,
            password,
            companyName,
            mobile,
            address,
            ...(gstin ? { gstin } : {}),
            noOfBranches: Number(noOfBranches),
            ...(plan ? { plan } : {}),
            subscriptionType: plan === "lifetime" ? "lifetime" : subscription,
            businesstype,
            ...(businesskind ? { businesskind } : {}),
            allowedmodules: preset ? profileModules(preset) : allModules,
            ...(preset?.fields ? { formfields: preset.fields } : {}),
          },
        },
      });

      if (lead?.id) {
        // The lead is now a client: mark it won and link the business; a failure here does not undo the sign-up.
        try {
          await editLead({ variables: { id: lead.id, input: { stage: "won", adminid: created?.createAdmin?.id } } });
        } catch (e) {
          console.error("Could not mark the lead won:", e);
        }
        navigate("/adminregister/leads");
        return;
      }
      navigate("/login");
    } catch (err: any) {
      const errorMessage = err?.message || "Registration failed. Try again.";
      setSubmitError(errorMessage);
    }
  };

  return (
    <LoginLayout>
      <div className="flex w-full max-w-4xl flex-col md:w-[52rem] md:flex-row">
        {/* Left: Form */}
        <div className="flex flex-1 flex-col justify-center md:pr-6">
          <h1 className="mb-4 text-center text-2xl font-bold tracking-tight text-slate-900">
            Admin Register
          </h1>

          <form onSubmit={handleRegister} className="w-full space-y-3">

            {/* Row 1: Company Name & Name */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <FormField
                  label="Company Name"
                  type="text"
                  name="companyName"
                  placeholder="Company Name"
                  value={companyName}
                  onChange={(e: any) => {
                    setCompanyNameError("");
                    setCompanyName(e.target.value);
                  }}
                  error={companyNameError}
                />
              </div>
              <div className="flex-1">
                <FormField
                  label="Name"
                  type="text"
                  name="name"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e: any) => {
                    setNameError("");
                    setName(e.target.value);
                  }}
                  error={nameError}
                />
              </div>
            </div>

            {/* Row 2: Mobile Number & Email */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <FormField
                  label="Mobile Number"
                  type="text"
                  name="mobile"
                  placeholder="Mobile Number"
                  value={mobile}
                  onChange={(e: any) => {
                    setMobileError("");
                    setMobile(e.target.value);
                  }}
                  error={mobileError}
                />
              </div>
              <div className="flex-1">
                <FormField
                  label="Email"
                  type="email"
                  name="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e: any) => {
                    setEmailError("");
                    setEmail(e.target.value);
                  }}
                  error={emailError}
                />
              </div>
            </div>

            {/* GSTIN (optional) — for e-Invoice / e-Way Bill; the full GST profile is in Business Settings */}
            <FormField
              label="GSTIN (optional)"
              type="text"
              name="gstin"
              placeholder="e.g. 24ABCDE1234F1Z5"
              value={gstin}
              onChange={(e: any) => setGstin(e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 15))}
            />

            {/* Row 3: Address — used on Sales Invoice print header */}
            <FormField
              label="Address"
              type="text"
              name="address"
              placeholder="Company Address"
              value={address}
              onChange={(e: any) => setAddress(e.target.value)}
              multiline
            />

            {/* Row 4: Password */}
            <FormField
              label="Password"
              type="password"
              name="password"
              placeholder="Password"
              value={password}
              onChange={(e: any) => {
                setPasswordError("");
                setPassword(e.target.value);
              }}
              error={passwordError}
            />

            {/* Split row for Branches and Business Type */}
            <div className="flex flex-row gap-3">
              <div className="flex-1">
                <FormField
                  label="No. of Branches"
                  type="number"
                  name="noOfBranches"
                  placeholder="1"
                  value={noOfBranches}
                  onChange={(e: any) => setNoOfBranches(e.target.value)}
                  error={""}
                />
              </div>

              <div className="flex-1">
                <FormField label="Business Type" name="businesstype" type="select" value={businesstype} searchable
                  options={BUSINESS_TYPE_OPTIONS}
                  onChange={(e: any) => { setBusinesstype(e.target.value || "retail"); setBusinesskind(""); }} />
              </div>
            </div>

            {kindOptions(businesstype).length > 0 && (
              <FormField label="Business Kind" name="businesskind" type="select" value={businesskind} searchable
                options={kindOptions(businesstype)} placeholder="Pick what the business sells or does"
                onChange={(e: any) => setBusinesskind(e.target.value || "")} />
            )}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <FormField label="Plan" name="plan" type="select" value={plan} searchable required
                  options={PLAN_OPTIONS} placeholder="Pick the plan"
                  onChange={(e: any) => setPlan(e.target.value || "")} />
              </div>
              {plan !== "lifetime" && (
                <div className="sm:w-40">
                  <FormField label="Billing" name="billing" type="select" value={subscription} searchable
                    options={BILLING_OPTIONS} onChange={(e: any) => setSubscription(e.target.value || "monthly")} />
                </div>
              )}
            </div>

            <Button type="submit" variant="primary" className="w-full h-9 font-semibold !mt-5">
              Register Admin
            </Button>

            {submitError && (
              <p className="text-[12px] text-red-600 text-center">{submitError}</p>
            )}
          </form>
        </div>

        {/* Divider */}
        <div className="hidden md:block w-px self-stretch bg-slate-200" />

        {/* Right: Image */}
        <div className="hidden md:flex md:flex-1 md:items-center md:justify-center md:pl-6">
          <img
            src={registerImage}
            alt="Register Visual"
            className="h-72 w-full max-w-xs object-contain"
          />
        </div>
      </div>
    </LoginLayout>
  );
};

export default AdminRegister;
