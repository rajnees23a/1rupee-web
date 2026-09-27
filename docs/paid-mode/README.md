# Restoring paid mode (the ₹1 dot)

On **27 Sep 2026** the ₹1 payment was switched off and the site became free. This folder
is everything needed to switch it back on, so nobody has to go digging through git history
or rebuild the flow from memory.

**To restore, say: "restore paid mode from docs/paid-mode".** Work through this file
top to bottom; every change is written out exactly.

---

## 0. What was NOT touched (so there is nothing to rebuild)

All of the Razorpay machinery is still in the repo, just unused:

| Kept | Where |
|---|---|
| `startDotPayment`, `confirmDotPayment` | `src/lib/pay.functions.ts` |
| `createOrder`, `capturePayment`, `fetchPayment`, `verifyCheckoutSignature` | `src/lib/server/razorpay.ts` |
| Webhook handler | `src/routes/api/razorpay-webhook.ts` |
| `create_dot_for_payment()` SQL | `supabase/migrations/20260924000001_init.sql` |
| `DOT_PRICE_PAISE`, `RAZORPAY_KEY_ID`, `RAZORPAY_TEST_MODE` | `src/lib/google-config.ts` |
| `createDotForPayment()` | `src/lib/server/supabase-admin.ts` |

So restoring is: re-wire the front end, put the ₹1 words back, restore three legal pages,
and (optionally) tighten the DB defaults again.

---

## 1. Database

The free-mode migration `20260927000005_free_dots.sql` relaxed two constraints. Paid mode
works fine with them relaxed — a ₹1 order simply passes `amount_paise: 100`, and
`create_dot_for_payment()` still enforces `amount = 100` itself.

Only if you want the old strictness back (and are sure no free dots exist):

```sql
alter table public.orders drop constraint if exists orders_amount_paise_check;
alter table public.orders add  constraint orders_amount_paise_check check (amount_paise = 100);
alter table public.orders alter column amount_paise set default 100;
-- only if every dot has a payment id:
alter table public.dots alter column razorpay_payment_id set not null;
```

Leave `create_free_dot()` in place — harmless, and useful if free mode ever returns.

---

## 2. `src/routes/index.tsx`

### 2a. Import
```diff
- import { claimFreeDot, getMyDot, type PublicDot } from "@/lib/pay.functions";
+ import { confirmDotPayment, getMyDot, startDotPayment, type PublicDot } from "@/lib/pay.functions";
+ import { RAZORPAY_TEST_MODE } from "@/lib/google-config";
```

### 2b. Replace `lightDot` with the paid `pay` flow
Delete the whole `lightDot` callback and put this back (it sat directly after `payDemo`):

```tsx
  const pay = useCallback(async () => {
    if (!place) return;
    if (!user?.verified) return payDemo();
    setPayError(null);
    setStep("paying");
    const back = (msg: string) => {
      setPayError(msg);
      setStep("found");
    };
    try {
      // Privacy: the PUBLIC dot sits ~50–100 m from you (or around the picked city) — never the exact spot.
      const j = dotSpot(place);
      const exactSpot = gpsRef.current; // stays in this browser only
      let ref: number | undefined;
      try {
        ref = Number(sessionStorage.getItem("1r_ref")) || undefined;
      } catch {
        /* storage unavailable */
      }
      const start = await startDotPayment({
        data: {
          city: place.city,
          state: place.state,
          lon: j.lon,
          lat: j.lat,
          note: note.trim().slice(0, NOTE_MAX),
          ...(ref ? { ref } : {}),
        },
      });
      if (!start.ok) return back(PAY_ERRORS[start.reason]);

      const Razorpay = await loadRazorpay();
      const rzp = new Razorpay({
        key: start.keyId,
        order_id: start.razorpayOrderId,
        amount: start.amount,
        currency: "INR",
        name: "Ek Diya",
        description: `Light up my dot in ${place.city}`,
        prefill: { name: start.name },
        theme: { color: "#ff6a3d" },
        modal: { ondismiss: () => back("Payment cancelled — your dot is waiting whenever you're ready.") },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setStep("paying");
          const done = await confirmDotPayment({ data: resp }).catch(() => null);
          if (!done || !done.ok) {
            return back(
              "We couldn't confirm the payment yet. If money was deducted, your dot will appear automatically — or it's refunded.",
            );
          }
          if (exactSpot) saveExactSpot(done.dot.number, exactSpot);
          showMyDot(done.dot, true);
          setPixels((p) => Math.max(p + 1, done.dot.number));
          try {
            sessionStorage.removeItem("1r_ref");
          } catch {
            /* ignore */
          }
          setStep("success");
        },
      });
      rzp.on("payment.failed", () => {
        /* Razorpay shows its own retry screen; we only react when the window closes */
      });
      rzp.open();
    } catch {
      back("Couldn't open the payment window. Check your connection and try again.");
    }
  }, [place, user, note, payDemo, showMyDot, dotSpot]);
```

Then change the button back: `onClick={() => void lightDot()}` → `onClick={() => void pay()}`.

### 2c. Put back the Razorpay Checkout loader
It was deleted from the bottom of the file, just above `PAY_ERRORS`:

```tsx
// ---- Razorpay Checkout ---------------------------------------------------------------------
type RazorpayInstance = { open: () => void; on: (event: string, cb: (e: unknown) => void) => void };
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;
let razorpayPromise: Promise<RazorpayCtor> | null = null;
function loadRazorpay(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  razorpayPromise ??= new Promise<RazorpayCtor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Razorpay missing")));
    s.onerror = () => {
      razorpayPromise = null;
      reject(new Error("Could not load Razorpay"));
    };
    document.head.appendChild(s);
  });
  return razorpayPromise;
}
```

### 2d. Swap `CLAIM_ERRORS` back to `PAY_ERRORS`
```tsx
const PAY_ERRORS: Record<"login" | "banned" | "too_many" | "not_configured" | "not_paid" | "server", string> = {
  login: "Please sign in with Google again.",
  banned: "This account can't light dots.",
  too_many: "Too many tries in a few minutes — take a breath and try again shortly.",
  not_configured: "Payments aren't set up yet on the server.",
  not_paid: "We couldn't confirm that payment.",
  server: "Something went wrong on our side. Please try again.",
};
```

### 2e. The "found" step (price card + CTA + test-mode note)
Current free version says `Free` / `ONE DOT PER ACCOUNT · YOURS FOREVER` / `LIGHT UP MY DOT`.
Restore to:

```tsx
            {user && (
              <p className="mt-1 text-xs text-muted-foreground">
                Paying as <span className="font-semibold text-foreground">{user.firstName}</span>
                {user.verified && (
                  <>
                    {" "}·{" "}
                    <button onClick={() => void doSignOut()} className="underline underline-offset-2 hover:text-foreground">
                      Not you?
                    </button>
                  </>
                )}
              </p>
            )}
            <div className="glass-card mt-5 rounded-3xl px-4 py-4">
              <p className="font-display text-3xl font-bold text-primary">₹1</p>
              <p className="mt-1 text-[0.68rem] font-semibold tracking-[0.2em] text-muted-foreground">
                ONE TIME · NO SUBSCRIPTION · NO HIDDEN CHARGES
              </p>
            </div>
            {payError && (
              <p className="mt-4 rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive">{payError}</p>
            )}
            <button
              onClick={() => void pay()}
              className="gradient-hot font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
            >
              LIGHT UP MY DOT FOR ₹1
            </button>
            <p className="mt-3 text-[0.7rem] text-muted-foreground">
              By continuing you agree to our{" "}
              <a href="/terms" target="_blank" className="underline underline-offset-2">Terms</a>,{" "}
              <a href="/privacy" target="_blank" className="underline underline-offset-2">Privacy Policy</a> and{" "}
              <a href="/refund" target="_blank" className="underline underline-offset-2">Refund Policy</a>.
            </p>
            {user?.verified ? (
              RAZORPAY_TEST_MODE && (
                <p className="mt-3 text-[0.7rem] text-muted-foreground">
                  Test mode — use Razorpay's test UPI/card. No real money moves.
                </p>
              )
            ) : (
              DEMO_MODE && (
                <p className="mt-3 text-[0.7rem] text-muted-foreground">
                  Demo checkout — no real money moves until the payment gateway is connected.
                </p>
              )
            )}
```

### 2f. The "paying" step
```diff
-            <p className="font-display mt-4 text-lg">Lighting your dot…</p>
-            <p className="mt-1 text-sm text-muted-foreground">Putting you on the map. One second.</p>
+            <p className="font-display mt-4 text-lg">Confirming your ₹1…</p>
+            <p className="mt-1 text-sm text-muted-foreground">
+              Your dot appears only after the payment is verified.
+            </p>
```

### 2g. Copy — exact swaps

| Now (free) | Restore to (paid) |
|---|---|
| `const title = "Ek Diya — light up your dot on India's live map";` | `const title = "Ek Diya — buy your ₹1 dot on India's live map";` |
| description: `"Put yourself on a live map of India — free. …"` | `"Buy the Ek Diya Dot for ₹1: your own numbered glowing dot on a live map of India, with your name, city and note, plus a downloadable Dot Card. One-time ₹1, delivered instantly. Not a donation or charity."` |
| og:image:alt `… One tap. One dot. One India.` | `… One Rupee. One Dot. One India.` |
| Hero line 1 `ONE TAP.` | `ONE RUPEE.` |
| `Light up your own glowing dot on India's live map — free.` | `Buy your own glowing dot on India's live map — ₹1, one time.` (the `free` is inside `<span className="text-foreground">`; becomes `₹1, one time`) |
| chip `Sign in` | `Pay ₹1` |
| hero CTA `LIGHT UP MY DOT` | `LIGHT UP MY DOT · ₹1` |
| counter `1 person = 1 dot` | `₹1 = 1 dot` |
| share text `I just lit up my dot on India's map ✨ … Light up yours:` | ``I just lit up my dot on India's map for ₹1 🇮🇳✨ I'm Dot #${formatIN(pixel.number)} from ${pixel.city}. Find your place:`` |
| `{/* light-up flow */}` | `{/* ₹1 flow */}` |
| `label="Light up your dot"` | `label="Light up your ₹1"` |
| invite banner button `Light mine` | `₹1` |

### 2h. Logo badge
Free mode replaced `₹1` with a glowing dot everywhere. Paid mode used the text badge:
```tsx
<span className="gradient-hot font-display grid size-9 place-items-center rounded-2xl text-sm font-bold text-primary-foreground">
  ₹1
</span>
```
Same swap in `src/components/LegalPage.tsx`, `src/routes/admin.tsx`, and `src/components/PixelCard.tsx`
(there it is `size-12 … rounded-full text-base`), plus `src/lib/pixel-card.ts`:
```diff
-  ctx.beginPath(); ctx.arc(140, 140, 13, 0, Math.PI * 2); ctx.fill();
+  ctx.fillText("₹1", 140, 154);
```

### 2i. JSON-LD
Free mode ships a `WebSite` object. Paid mode shipped `Product` + `Offer` — restore it
(it matters for payment-gateway review):
```tsx
            "@context": "https://schema.org",
            "@type": "Product",
            name: SITE.productName,
            description:
              "A digital novelty item: one permanent numbered glowing dot on a live map of India, shown with your first name, city and a short note, plus a downloadable Dot Card image. Delivered instantly on screen.",
            brand: { "@type": "Brand", name: SITE.name },
            category: "Digital goods",
            url: `${SITE_URL}/pricing`,
            image: `${SITE_URL}/og-image.png`,
            offers: {
              "@type": "Offer",
              price: "1.00",
              priceCurrency: "INR",
              availability: "https://schema.org/InStock",
              url: SITE_URL,
              seller: { "@type": "Organization", name: SITE.legalName, url: SITE_URL },
            },
```

### 2j. Footer
```tsx
          <p className="mx-auto mt-2 max-w-md text-xs text-muted-foreground">
            We sell one digital product: the {SITE.name} Dot — your own numbered glowing dot on this live map of
            India, plus a downloadable Dot Card. <span className="text-foreground">₹1, one time, inclusive of all
            taxes, delivered instantly.</span>
          </p>
          <p className="mx-auto mt-2 max-w-md text-xs text-muted-foreground">
            Not a charity, NGO, donation platform or fundraiser. Nothing is collected for any other person or cause.
          </p>
```

### 2k. About sheet
Heading `One tap. One dot. One India.` → `One rupee. One dot. One India.`, body back to
"We sell one digital thing: the **Ek Diya Dot**. ₹1 buys you a permanent numbered dot…",
step 1 back to `["1", "Pay ₹1", "One time, all taxes included. UPI or card. No subscription."]`,
step 3 label `Your dot is delivered`, and the closing line back to
"A fun internet product — not a charity, NGO, donation platform, fundraiser, government scheme,
crypto/NFT or investment. Nothing is collected for anyone else: your ₹1 is simply the price of your dot."

### 2l. FAQ
Replace the whole `FAQ` array with:

```tsx
const FAQ: [string, string][] = [
  ["What is Ek Diya?", "An online shop with exactly one thing for sale: the Ek Diya Dot. For ₹1 you get your own numbered glowing dot on this live map of India — and the more dots people buy, the brighter the country gets."],
  [
    "What exactly do I get for my ₹1?",
    "Four things, instantly: (1) one permanent numbered dot on the live map, (2) your first name, city and a short note shown when someone taps it, (3) a downloadable Dot Card image you can share, and (4) a personal link that flies straight to your dot.",
  ],
  ["Is it really just ₹1?", "Yes. ₹1 one time, inclusive of all taxes. No subscription, no auto-debit, no hidden charges. See the Pricing page."],
  [
    "Is it a donation or a fundraiser?",
    "No. Ek Diya is not a charity, NGO, donation platform or fundraiser, and nothing is collected on behalf of any other person or cause. Your ₹1 is simply the price of the digital dot you're buying — like buying a sticker or a wallpaper. It isn't tax-deductible.",
  ],
  [
    "Where does my ₹1 go?",
    "It's the sale price of your dot. It covers the map, hosting, database and payment-gateway fees — nothing is passed on to anyone else.",
  ],
  ["When does my dot appear?", "Right after your payment is verified on our server. Clicking a button alone never creates a dot."],
  ["Can anyone see where I live?", "No. Everyone else sees your dot about 50–100 metres away from where you are, in a random direction. Only you, on your own phone or laptop, see it at your exact spot — that exact spot never leaves your device."],
  ["What do other people see?", "Your first name, city and state, your dot number and your note. Never your email, surname or phone number."],
  ["Is my payment safe?", "Payments go through a licensed payment gateway using UPI or cards. We never see your card number, UPI PIN or bank password."],
  ["Can I change or remove my note?", "Yes — email us from the Contact page and we'll edit or remove it. We also remove notes that are abusive or share private details."],
  ["Can I get a refund?", "Failed or double payments are refunded automatically in 5–7 working days. A successful ₹1 that created your dot can't be refunded — see the Refund Policy."],
];
```

---

## 3. Other components

| File | Restore |
|---|---|
| `src/components/WelcomePopup.tsx` | `One dot at a time.` → `One ₹1 at a time.`; body back to "…one thing for sale: a glowing dot. ₹1 buys you one, right near your city, with your name and a note on it. No app, no drama — just you, ₹1, and a dot that says…"; chip `🎁 Free, always` → `💳 Secure via Razorpay`; CTA `LIGHT UP MY DOT` → `LIGHT UP MY DOT · ₹1` |
| `src/components/HowItWorks.tsx` | card title `Sign in. Get a dot.` → `Pay ₹1. Get a dot.`; body back to "It's a ₹1 purchase, not a donation — pay once and your own glowing dot pops up right near you. Noida, Nagpur, Nellore, wherever you are."; card title `What's the catch? None.` → `Is my ₹1 safe? Yep.`; its three bullets back to Razorpay / one-time-taxes-included / money-cut-no-dot-refund; `One guy, one map, one dot at a time 🙂` → `One guy, one map, one rupee 🙂`; last card body `one person at a time` → `one rupee at a time`; badge dot → `₹1`; CTA → `LIGHT UP MY DOT · ₹1` |
| `src/components/ActivityTicker.tsx` | `"lit a dot"` → `"lit up ₹1"` |
| `src/components/IndiaMap.tsx` | popup meta `` `Lit ${timeAgo(...)}` `` → `` `Lit up ₹1 · ${timeAgo(...)}` `` |
| `src/components/PixelCard.tsx` | quote `“I'm on India's map.”` → `“I lit up India with ₹1.”` |
| `src/routes/admin.tsx` | `Dots today` / `Dots total` → `Paid today` / `Paid total` with `` sub={`₹${formatIN(...)}`} `` |

---

## 4. `src/lib/site-info.ts`

Add back, just above `lastUpdated`:
```ts
  /** The single product we sell, and its price (shown on Pricing / Terms / footer). */
  productName: "Ek Diya Dot",
  price: "₹1",
```
And the `legalName` comment: `/** Legal name of the person or company that runs the site and receives the ₹1. */`

---

## 5. Legal pages

1. Copy `pricing.tsx`, `shipping.tsx`, `refund.tsx` from **this folder** into `src/routes/`,
   overwriting the "nothing is for sale" stubs.
2. `src/components/LegalPage.tsx` — restore the full link set:
   ```ts
   export const LEGAL_LINKS = [
     { to: "/about", label: "About us" },
     { to: "/pricing", label: "Pricing" },
     { to: "/shipping", label: "Delivery" },
     { to: "/refund", label: "Refunds" },
     { to: "/terms", label: "Terms" },
     { to: "/privacy", label: "Privacy" },
     { to: "/contact", label: "Contact" },
   ] as const;
   ```
3. `public/sitemap.xml` — add `/pricing`, `/shipping`, `/refund` back.
4. `src/routes/about.tsx` — the free version is a rewrite; the ₹1 version is in git, or rewrite
   it around "sells a single digital product, the Ek Diya Dot, ₹1 one time, inclusive of all taxes",
   plus the "What we are not" (not a charity/NGO/fundraiser) and "Why it exists" sections.
5. `src/routes/terms.tsx` — replace section 2 (`What you get`) and section 3
   (`It is free — there are no payments`) with the paid versions: `2. What you get for ₹1` and
   `3. Payments` (gateway-processed, dot only after confirmation, never see card/UPI PIN, link to
   `/refund`). Intro back to "sells one digital product: for ₹1 you buy the {SITE.productName}…".
   Liability clause: "limited to the amount you have paid us, which is nil — this site is free."
   → "limited to the amount you paid us (₹1 per dot)." Section 5 "without refund" wording returns.
6. `src/routes/privacy.tsx` — add back the `Payment details` bullet, "and to confirm your payment"
   in the purposes list, "our payment gateway" in the sharing list, and payment-record retention.
7. `src/routes/contact.tsx` — intro back to "Questions about your dot, a payment, or a note you
   want removed?" and "For payments, include your Dot number and payment reference/UTR."

---

## 6. Before going live again

- Razorpay/Cashfree account must be **approved** — see the project notes for the rejection history
  and the correct category (`ecommerce → digital_goods`, never donations/NGO).
- Live keys + live webhook `https://ekdiya.in/api/razorpay-webhook` in Cloudflare secrets.
- OG image: the free-mode one has no ₹1; regenerate if the paid wording should be on it.
- Test the whole flow in Razorpay **test mode** first.

## 7. Check nothing was missed

```bash
grep -rn "claimFreeDot\|createFreeDot" src/     # should only appear in pay.functions.ts / supabase-admin.ts
grep -rn "free" src/routes/terms.tsx            # no "this site is free" claims left
grep -rcn "₹" src/routes/index.tsx              # should be back in the double digits
```
