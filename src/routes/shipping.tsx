import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/shipping")({
  head: () => ({
    meta: [
      { title: `Shipping & Delivery Policy — ${SITE.name}` },
      {
        name: "description",
        content: `${SITE.name} sells a digital product only. Nothing is physically shipped — your dot is delivered on screen within seconds of payment.`,
      },
    ],
  }),
  component: Shipping,
});

function Shipping() {
  return (
    <LegalPage
      title="Shipping & Delivery Policy"
      intro={`${SITE.name} sells a digital product only. Nothing physical is shipped, so there are no shipping charges, no courier and no delivery address.`}
    >
      <Section title="1. What is delivered">
        <p>
          After your ₹1 payment is confirmed you receive the <strong>{SITE.name} Dot</strong>: your numbered dot on our
          live map of India, your public name/city/note entry, a downloadable Dot Card image (PNG) and your personal
          map link. All of it is delivered inside your browser on this website.
        </p>
      </Section>

      <Section title="2. When it is delivered">
        <p>
          <strong>Instantly — usually within a few seconds</strong> of our server receiving payment confirmation from
          the payment gateway. Your dot appears on the map and your Dot Card is shown on screen straight away, ready to
          download or share.
        </p>
        <p>
          In rare cases a bank or UPI confirmation can take a few minutes. If it does, your dot is created
          automatically as soon as the confirmation arrives — you do not need to pay again.
        </p>
      </Section>

      <Section title="3. Where it is delivered">
        <p>
          On <a className="text-primary" href={SITE.url}>{SITE.url}</a>, in the browser you paid from, and on the public
          map for everyone. Sign in with the same Google account on any device to see your dot again. We do not need,
          ask for, or use a postal address.
        </p>
      </Section>

      <Section title="4. Shipping charges">
        <p>
          <strong>None.</strong> The total you pay is ₹1. There are no shipping, handling, delivery or convenience
          charges of any kind.
        </p>
      </Section>

      <Section title="5. If your dot does not arrive">
        <p>
          If money left your account and no dot appeared, email{" "}
          <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a> with the payment
          reference/UTR, the amount and the date. We reply within 3 working days and will either deliver your dot or
          refund you — see the <a className="text-primary" href="/refund">Refund &amp; Cancellation Policy</a>.
        </p>
      </Section>

      <Section title="6. International buyers">
        <p>
          The site is intended for buyers in India and prices are in Indian Rupees (INR). Because delivery is digital,
          the product reaches you the same way wherever you open the site from.
        </p>
      </Section>
    </LegalPage>
  );
}
