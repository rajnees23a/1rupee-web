import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: `About us — ${SITE.name}` },
      {
        name: "description",
        content: `${SITE.name} is a free live map of India that anyone can put themselves on: sign in, pick your city, and your own glowing dot appears.`,
      },
    ],
  }),
  component: About,
});

function About() {
  return (
    <LegalPage
      title="About us"
      intro={`${SITE.name} is a small independent website with one idea: a live map of India that anyone can put themselves on, for free.`}
    >
      <Section title="What this is">
        <p>
          A dark map of India that slowly lights up. Sign in with Google, confirm the area you're in, leave a short
          note if you feel like it, and a glowing dot appears near your city. That's the whole thing.
        </p>
        <p>You get, straight away:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>one permanent, numbered dot on the public map;</li>
          <li>your first name, city/state and a short public note shown when someone taps your dot;</li>
          <li>a downloadable Dot Card image (PNG) you can save and share;</li>
          <li>a personal link that opens the map at your dot.</li>
        </ul>
      </Section>

      <Section title="It's free">
        <p>
          <strong>There is no payment anywhere on this site.</strong> Nothing is for sale, there's no card or UPI
          step, no subscription, and we never ask you for money. Lighting a dot costs nothing.
        </p>
        <p>
          It's also <strong>not a charity, NGO, fundraiser, donation platform or crowdfunding campaign</strong>. We
          don't collect money for any person, cause or organisation — we don't collect money at all.
        </p>
      </Section>

      <Section title="Why sign in at all">
        <p>
          Only to keep it fair: <strong>one dot per Google account</strong>, so the map fills up with people rather
          than duplicates. It also means you can open your dot again from any device. We never see your password and
          we never post anything anywhere on your behalf.
        </p>
      </Section>

      <Section title="Why it exists">
        <p>
          India has over a billion people and almost none of us ever show up on the same screen at the same time.
          {" "}{SITE.name} is a playful experiment: a map that gets brighter as more people put themselves on it.
        </p>
        <p>
          It's built and run for fun by one person, not a company or a movement. There's no cause attached to it and
          nothing is being campaigned for.
        </p>
      </Section>

      <Section title="Who runs it">
        <p>
          <strong>{SITE.legalName}</strong>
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
