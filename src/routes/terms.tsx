import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: `Terms of Use — ${SITE.name}` }] }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage
      title="Terms of Use"
      intro={`${SITE.name} is a free live map of India that anyone can put themselves on. Nothing is sold here and no payment is taken. By using the site you agree to these terms.`}
    >
      <Section title="1. Who runs this">
        <p>
          {SITE.name} is operated by <strong>{SITE.legalName}</strong>, {SITE.address} (“we”, “us”). Contact:{" "}
          <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a>.
        </p>
      </Section>

      <Section title="2. What you get">
        <p>
          Signing in lets you light <strong>one digital dot</strong> with its own Dot number, shown on the public map
          at an approximate location near you, together with the first name and note you choose. You also get a
          downloadable Dot Card image and a personal link to your dot.
        </p>
        <p>
          A dot is a digital, decorative entry on this website. It is <strong>not</strong> an investment, a security, a
          crypto-asset/NFT, or ownership of any land or map area, and it has no resale or monetary value.
        </p>
        <p>
          We offer no guarantee that the site, the map or your dot will remain available, and we may change or end the
          project at any time.
        </p>
      </Section>

      <Section title="3. It is free — there are no payments">
        <p>
          <strong>This site takes no money from you.</strong> There is no price, no payment gateway, no subscription
          and no billing of any kind. We never ask you for card, UPI or bank details, and you should treat any message
          claiming otherwise in our name as fraudulent.
        </p>
        <p>
          We are likewise <strong>not a charity, NGO, fundraiser, donation platform or crowdfunding campaign</strong>,
          and we do not collect money on behalf of any other person, cause, trust or organisation.
        </p>
        <p>
          If a paid feature is ever introduced, it will be announced on the site beforehand and these terms will be
          updated first.
        </p>
      </Section>

      <Section title="4. Your account">
        <p>
          You sign in with Google. You must be at least 18, or use the site with the consent and supervision of a parent
          or guardian. Keep your Google account secure; you are responsible for activity under it.
        </p>
      </Section>

      <Section title="5. Your name and note are public">
        <p>Anyone who taps your dot can see your first name, city/state, Dot number and note. Please don't write anything that:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>is abusive, hateful, sexual, violent, defamatory or harassing;</li>
          <li>shares anyone's phone number, address or other private details;</li>
          <li>promotes a business, links, scams, politics campaigns or illegal activity;</li>
          <li>impersonates someone else.</li>
        </ul>
        <p>
          We may hide or edit notes and names, or remove dots, that break these rules or the law. You can
          report any note using the contact details above.
        </p>
      </Section>

      <Section title="6. Location">
        <p>
          We use your location only with your permission. Everyone else sees your dot about 50–100 metres away from
          where you are, in a random direction — never your exact spot. Your exact spot stays only on your own device. See the <a className="text-primary" href="/privacy">Privacy Policy</a>.
        </p>
      </Section>

      <Section title="7. The map and the site">
        <p>
          Map tiles are provided by CARTO and OpenStreetMap contributors. India's boundary is shown as per official maps.
          We may change, pause or discontinue features of the site. We try to keep your dot on the map for as long as the
          project runs, but we can't guarantee the site will be available forever or without interruption.
        </p>
      </Section>

      <Section title="8. Liability">
        <p>
          The site is provided “as is”. To the extent permitted by law, our total liability to you for any claim is
          limited to the amount you have paid us, which is nil — this site is free.
        </p>
      </Section>

      <Section title="9. Law and disputes">
        <p>
          These terms are governed by the laws of India. Courts at {SITE.jurisdictionCity} will have exclusive
          jurisdiction. For complaints, contact our Grievance Officer: {SITE.grievanceOfficer},{" "}
          <a className="text-primary" href={`mailto:${SITE.grievanceEmail}`}>{SITE.grievanceEmail}</a>.
        </p>
      </Section>

      <Section title="10. Changes">
        <p>We may update these terms. The “Last updated” date above shows the latest version.</p>
      </Section>
    </LegalPage>
  );
}
