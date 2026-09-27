import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

/**
 * Left over from when a dot cost ₹1. Nothing is sold on the site any more, so a
 * Delivery page would be meaningless — this just says so and points home.
 * Safe to delete the file outright: `git rm src/routes/shipping.tsx`.
 */
export const Route = createFileRoute("/shipping")({
  head: () => ({ meta: [{ title: `Delivery — ${SITE.name}` }, { name: "robots", content: "noindex" }] }),
  component: Gone,
});

function Gone() {
  return (
    <LegalPage title="Delivery" intro={`${SITE.name} is free — there is nothing to buy, so this page no longer applies.`}>
      <Section title="Nothing is for sale here">
        <p>
          Lighting a dot costs nothing. There is no price, no payment step and no billing of any kind, so there is no
          delivery or shipping policy to describe. See <a className="text-primary" href="/about">About us</a> or the{" "}
          <a className="text-primary" href="/terms">Terms of Use</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
