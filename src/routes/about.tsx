import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: `About us — ${SITE.name}` },
      {
        name: "description",
        content: `${SITE.name} sells a ₹1 digital novelty item: one numbered glowing dot on a live map of India, plus a downloadable Dot Card.`,
      },
    ],
  }),
  component: About,
});

function About() {
  return (
    <LegalPage
      title="About us"
      intro={`${SITE.name} is a small independent website that sells one thing: a ₹1 digital novelty item — your own numbered glowing dot on a live map of India.`}
    >
      <Section title="What we sell">
        <p>
          We sell a single digital product, the <strong>{SITE.name} Dot</strong>, priced at{" "}
          <strong>₹1 (one rupee), one time, inclusive of all taxes</strong>. When you buy one, you immediately receive:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>one permanent, numbered dot on our live public map of India;</li>
          <li>your first name, city/state and a short public note shown when someone taps your dot;</li>
          <li>a downloadable Dot Card image (PNG) you can save and share;</li>
          <li>a personal link that opens the map at your dot.</li>
        </ul>
        <p>
          The dot is delivered on screen within seconds of the payment being confirmed. Full details are on our{" "}
          <a className="text-primary" href="/pricing">Pricing</a> and{" "}
          <a className="text-primary" href="/shipping">Delivery</a> pages.
        </p>
      </Section>

      <Section title="What we are not">
        <p>
          This is important, so we say it plainly: <strong>{SITE.name} is not a charity, NGO, fundraiser, donation
          platform or crowdfunding campaign.</strong> We do not collect money on behalf of any person, cause,
          trust or organisation, and no part of your ₹1 is passed on to anyone else.
        </p>
        <p>
          Your ₹1 is the <strong>price of the digital item you are buying</strong>, exactly like buying a sticker,
          a wallpaper or an in-game item. It is not tax-deductible, it is not an investment or a security, it is not
          a crypto-asset or NFT, and it carries no resale or monetary value.
        </p>
      </Section>

      <Section title="Why it exists">
        <p>
          India has over a billion people and almost none of us ever show up on the same screen at the same time.{" "}
          {SITE.name} is a playful experiment: a dark map of India that slowly lights up, one tiny dot at a time, as
          more people buy their spot on it. The price is ₹1 so that literally anyone can own one.
        </p>
        <p>
          It is built and run for fun by one person, not a company or a movement. There is no cause attached to it and
          nothing is being campaigned for.
        </p>
      </Section>

      <Section title="Who runs it">
        <p>
          <strong>{SITE.legalName}</strong> (sole proprietor)
          <br />
          {SITE.address}
          <br />
          Email: <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a>
        </p>
        <p>
          Website: <a className="text-primary" href={SITE.url}>{SITE.url}</a>. For anything else, see{" "}
          <a className="text-primary" href="/contact">Contact us</a>.
        </p>
      </Section>

      <Section title="Your privacy">
        <p>
          Public dots are placed at an approximate spot near your city — never at your exact address or GPS point. We
          never publish your email, surname or phone number. See the{" "}
          <a className="text-primary" href="/privacy">Privacy Policy</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
