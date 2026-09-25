import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: `Privacy Policy — ${SITE.name}` }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="Short version: we show a rough area, your first name and your note on the map — never your exact location, email or phone. Here are the details."
    >
      <Section title="1. What we collect">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>From Google sign-in:</strong> your name, email address and profile picture.
          </li>
          <li>
            <strong>Approximate location:</strong> with your permission, your browser's location. Before anything is
            sent to us it is moved 50–100 metres in a random direction; your exact GPS position stays only in your own
            browser and is never sent to or stored on our servers.
          </li>
          <li>
            <strong>What you write:</strong> your note for strangers.
          </li>
          <li>
            <strong>Payment details:</strong> the payment status and reference ID from our payment gateway. Card, UPI and
            bank details are handled by the gateway — we never receive them.
          </li>
          <li>
            <strong>Basic technical data:</strong> device/browser type and a few settings saved in your browser (for
            example, whether you hid a panel).
          </li>
        </ul>
      </Section>

      <Section title="2. What is public">
        <p>
          Your <strong>first name</strong>, <strong>city and state</strong>, <strong>Dot number</strong>, the time you
          joined and your <strong>note</strong> are visible to anyone on the map and on your shareable Dot Card. Your dot
          is shown about 50–100 metres away from where you are, in a random direction. Your email, surname, phone and exact
          location are never shown.
        </p>
      </Section>

      <Section title="3. Why we use it">
        <ul className="list-disc space-y-1 pl-5">
          <li>to create and show your dot, and to confirm your payment;</li>
          <li>to prevent fraud, spam and abusive notes;</li>
          <li>to count referrals when someone joins using your link;</li>
          <li>to contact you about your dot or a support request.</li>
        </ul>
        <p>We don't sell your personal data and we don't use it for advertising.</p>
      </Section>

      <Section title="4. Who we share it with">
        <p>
          Only the service providers needed to run the site: Google (sign-in), our database/hosting provider, our payment
          gateway, and map providers (CARTO / OpenStreetMap) that load map images. We may disclose information if required
          by law.
        </p>
      </Section>

      <Section title="5. How long we keep it">
        <p>
          We keep your dot and account details while the project runs, and payment records for as long as tax and
          accounting laws require. When you ask us to delete your account, we remove your name, email and note and keep
          only an anonymous dot and payment record.
        </p>
      </Section>

      <Section title="6. Your rights">
        <p>
          Under India's Digital Personal Data Protection Act, 2023 you can ask to access, correct or erase your personal
          data, withdraw consent, or raise a grievance. Email{" "}
          <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a>. Grievance Officer:{" "}
          {SITE.grievanceOfficer}, <a className="text-primary" href={`mailto:${SITE.grievanceEmail}`}>{SITE.grievanceEmail}</a>.
        </p>
      </Section>

      <Section title="7. Children">
        <p>
          The site is meant for people aged 18 and above. If you're under 18, please use it only with a parent or
          guardian's consent.
        </p>
      </Section>

      <Section title="8. Contact">
        <p>
          {SITE.legalName}, {SITE.address}. <a className="text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a>
        </p>
      </Section>
    </LegalPage>
  );
}
