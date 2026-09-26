/**
 * Business details shown on the About / FAQ / Terms / Privacy / Refund / Contact pages.
 * Payment gateways (Razorpay, Cashfree…) check these pages when approving the account.
 */
export const SITE = {
  name: "Ek Diya",
  url: "https://ekdiya.in",
  /** Legal name of the person or company that runs the site and receives the ₹1. */
  legalName: "Rajneesh Singh",
  address: "Greater Noida West, Uttar Pradesh 201306, India",
  email: "hello@ekdiya.in",
  /** Leave empty to show no phone number (contact by email only). */
  phone: "",
  /** India's IT Rules & DPDP Act expect a named grievance officer. */
  grievanceOfficer: "Rajneesh Singh",
  grievanceEmail: "grievance@ekdiya.in",
  /** Courts for disputes (Terms). */
  jurisdictionCity: "Greater Noida, Uttar Pradesh",
  /** The single product we sell, and its price (shown on Pricing / Terms / footer). */
  productName: "Ek Diya Dot",
  price: "₹1",
  lastUpdated: "26 September 2026",
};
