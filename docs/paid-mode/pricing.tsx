import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: `Pricing — ${SITE.name}` },
      {
        name: "description",
        content: `One product, one price: the ${SITE.name} Dot costs ₹1, one time, inclusive of all taxes, delivered instantly.`,
      },
    ],
  }),
  component: Pricing,
});

const INCLUDED = [
  ["One numbered dot on the live map", "Permanent. It stays on the map with its own Dot number."],
  ["Your name, city and note", "Your first name, city/state and a note of up to 140 characters, shown when anyone taps your dot."],
  ["A downloadable Dot Card", "A PNG image of your dot with its number — save it or share it anywhere."],
  ["Your personal map link", "A link that opens the map and flies straight to your dot."],
];

function Pricing() {
  return (
    <LegalPage
      title="Pricing"
      intro={`${SITE.name} sells one digital product at one price. No plans, no tiers, no subscription.`}
    >
      <Section title="The product">
        <div className="rounded-3xl border border-border p-5">
          <p className="font-display text-lg font-semibold text-foreground">{SITE.name} Dot</p>
          <p className="font-display mt-1 text-4xl font-bold text-foreground">
            ₹1.00 <span className="text-base font-semibold text-muted-foreground">one time</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Price inclusive of all applicable taxes. Charged once. No subscription, no auto-debit, no renewal, no
            hidden charges.
          </p>
        </div>
      </Section>

      <Section title="What ₹1 includes">
        <ul className="list-disc space-y-1 pl-5">
          {INCLUDED.map(([t, d]) => (
            <li key={t}>
              <strong>{t}</strong> — {d}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="What the ₹1 pays for">
        <p>
          The ₹1 is the sale price of the digital item described above. It covers our map, hosting, database and
          payment-gateway costs. <strong>It is not a donation or contribution</strong>, nothing is collected on behalf
          of any other person, cause or organisation, and it is not eligible for any tax deduction.
        </p>
      </Section>

      <Section title="How you pay">
        <p>
          Payments are handled by our payment gateway. You can pay by <strong>UPI, debit card, credit card, net
          banking or wallet</strong>. We never see or store your card number, UPI PIN or bank password.
        </p>
        <p>
          Your dot is created only after the gateway confirms your payment to our server. Clicking a button alone never
          creates a dot and never charges you.
        </p>
      </Section>

      <Section title="Delivery and refunds">
        <p>
          Delivery is instant and fully digital — see our{" "}
          <a className="text-primary" href="/shipping">Delivery Policy</a>. For cancellations and refunds, see the{" "}
          <a className="text-primary" href="/refund">Refund &amp; Cancellation Policy</a>.
        </p>
      </Section>

      <Section title="Buying one">
        <p>
          Go to the <a className="text-primary" href="/">home page</a>, tap “Light up my dot · ₹1”, sign in with Google,
          confirm your city and note, and pay ₹1.
        </p>
      </Section>
    </LegalPage>
  );
}
