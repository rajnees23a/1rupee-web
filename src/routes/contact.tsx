import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: `Contact — ${SITE.name}` }] }),
  component: Contact,
});

function Contact() {
  return (
    <LegalPage title="Contact us" intro="Questions about your dot, a payment, or a note you want removed? We're here.">
      <Section title="Email">
        <p>
          <a className="text-lg font-semibold text-primary" href={`mailto:${SITE.email}`}>{SITE.email}</a>
          <br />
          We reply within 3 working days. For payments, include your Dot number and payment reference/UTR.
        </p>
      </Section>

      {SITE.phone && (
        <Section title="Phone">
          <p>{SITE.phone}</p>
        </Section>
      )}

      <Section title="Report a note or name">
        <p>
          Seen something abusive or someone's private details on the map? Email us with the Dot number and we'll review
          it quickly.
        </p>
      </Section>

      <Section title="Grievance Officer">
        <p>
          {SITE.grievanceOfficer}
          <br />
          <a className="text-primary" href={`mailto:${SITE.grievanceEmail}`}>{SITE.grievanceEmail}</a>
        </p>
      </Section>

      <Section title="Address">
        <p>
          {SITE.legalName}
          <br />
          {SITE.address}
        </p>
      </Section>
    </LegalPage>
  );
}
