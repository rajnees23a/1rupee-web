import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/refund")({
  head: () => ({ meta: [{ title: `Refund & Cancellation Policy — ${SITE.name}` }] }),
  component: Refund,
});

function Refund() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      intro="₹1 lights up your dot instantly, so it's a one-time, non-refundable payment — except when something goes wrong on our side or with the payment."
    >
      <Section title="1. One-time payment">
        <p>
          Each dot costs ₹1, paid once. There is no subscription, no auto-debit and no hidden charge. Because your
          dot is delivered immediately after payment is confirmed, a completed ₹1 payment can't be cancelled.
        </p>
      </Section>

      <Section title="2. When you get your money back">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Money deducted but no dot created</strong> (payment failed or timed out) — refunded automatically to
            the same UPI/card/bank account.
          </li>
          <li>
            <strong>Charged twice</strong> for the same dot — the extra payment is refunded.
          </li>
          <li>
            <strong>Our mistake</strong> — if your dot never appeared because of a problem on our side, write to us and
            we'll fix it or refund you.
          </li>
        </ul>
        <p>
          Refunds usually reach your account in <strong>5–7 working days</strong>, depending on your bank.
        </p>
      </Section>

      <Section title="3. How to ask for help">
        <p>
          Email <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a> with your Dot number (if
          any), the payment reference/UTR and the date. We reply within 3 working days.
        </p>
      </Section>

      <Section title="4. Removed dots">
        <p>
          If a dot is removed because its name or note broke our{" "}
          <a className="text-primary" href="/terms">Terms of Use</a>, the ₹1 is not refunded.
        </p>
      </Section>
    </LegalPage>
  );
}
