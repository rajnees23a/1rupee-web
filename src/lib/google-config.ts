/**
 * Public config shared by browser + server. Nothing here is secret.
 */

// OAuth Client ID of Google Cloud project "1rupee" (rupee-509621). Public by design.
export const GOOGLE_CLIENT_ID =
  (import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined) ||
  "103870558291-9jo5vk0b7c7u66mn8alglpddo0opsvte.apps.googleusercontent.com";

// Supabase project "1rupee" (Mumbai). The URL is public; the secret key lives only in .env.local.
export const SUPABASE_URL = "https://qxqcfuuaxirqjkewrthn.supabase.co";

// Razorpay Key ID (public — it is shown in the checkout). The Key SECRET lives only in .env.local.
// rzp_test_… = test mode (no real money). Switch to the rzp_live_… key at launch.
export const RAZORPAY_KEY_ID =
  (import.meta.env["VITE_RAZORPAY_KEY_ID"] as string | undefined) || "rzp_test_Tg2bzVf1c9seDy";
export const RAZORPAY_TEST_MODE = RAZORPAY_KEY_ID.startsWith("rzp_test_");

// Every dot costs exactly ₹1 = 100 paise.
export const DOT_PRICE_PAISE = 100;
