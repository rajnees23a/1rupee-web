import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SITE } from "@/lib/site-info";

export const LEGAL_LINKS = [
  { to: "/about", label: "About us" },
  { to: "/pricing", label: "Pricing" },
  { to: "/shipping", label: "Delivery" },
  { to: "/refund", label: "Refunds" },
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
  { to: "/contact", label: "Contact" },
] as const;

/** Small row of links to the policy pages (used in sheets, flow and page footers). */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav className={`flex flex-wrap justify-center gap-x-3 gap-y-1 text-[0.7rem] text-muted-foreground ${className}`}>
      {LEGAL_LINKS.map((l) => (
        <Link key={l.to} to={l.to} className="underline-offset-2 hover:text-foreground hover:underline">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

/** Shared layout for Terms / Privacy / Refund / Contact. */
export function LegalPage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="surface-night min-h-dvh px-4 pt-6 pb-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="inline-flex items-center gap-2">
          <span className="gradient-hot font-display grid size-9 place-items-center rounded-2xl text-sm font-bold text-primary-foreground">
            ₹1
          </span>
          <span className="font-display text-sm font-semibold tracking-tight">{SITE.name}</span>
        </Link>

        <h1 className="font-display mt-10 text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-2 text-xs text-muted-foreground">Last updated: {SITE.lastUpdated}</p>
        {intro && <p className="mt-5 text-base text-muted-foreground">{intro}</p>}

        <div className="legal-prose mt-8 space-y-7 text-sm leading-relaxed">{children}</div>

        <div className="mt-14 border-t border-border pt-6">
          <LegalLinks className="justify-start" />
          <Link to="/" className="mt-4 inline-block text-sm font-semibold text-primary">
            ← Back to the map
          </Link>
        </div>
      </div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display mb-2 text-lg font-semibold">{title}</h2>
      <div className="space-y-2 text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </section>
  );
}
