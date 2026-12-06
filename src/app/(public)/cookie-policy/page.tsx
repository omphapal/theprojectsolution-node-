import ContentPage from "@/components/ui/ContentPage";
import { CookieSettingsButton } from "@/components/layout/ConsentAndTracking";
import { meta } from "@/lib/seo";
export const metadata = meta({ title: "Cookie Policy", description: "Which cookies and similar technologies The Project Solution uses, and how to control them.", path: "/cookie-policy" });

const STORAGE: [string, string, string][] = [
  ["tps-consent", "Essential", "Remembers your cookie choice."],
  ["tps:project-shortlist:v1, tps:compare:v1, tps:recent:v1, tps:checklist:v1", "Essential", "Your saved projects, comparison list, recently viewed projects and checklist progress. Stored only in this browser."],
  ["tps-custom-draft", "Essential", "A draft of the custom project form so you don’t lose your answers. Deleted after you submit."],
  ["XSRF-TOKEN, JSESSIONID", "Essential", "Security token for forms and, for administrators only, the sign-in session."],
  ["tps_lead", "Essential (after an enquiry)", "Set only after you submit the short project form and it has been saved. A random, HttpOnly token that unlocks the project catalogue (names and full details) in this browser and pre-fills your details next time. Expires after 180 days; “Not you?” in the form clears it and locks the catalogue again."],
  ["tps-vid", "Analytics (optional)", "A random visitor ID, created only after you accept analytics. Lets us count returning visits."],
  ["tps-session, tps-utm", "Analytics (optional)", "A random session ID that renews after 30 minutes of inactivity, and the campaign tag of the link you arrived from."],
];

/**
 * Cookie Policy: admin-managed text first, then a factual description of what the site's own
 * analytics collects — generated from the implementation so it cannot drift from the code.
 */
export default function Page() {
  return (
    <ContentPage slug="cookie-policy" title="Cookie Policy" path="/cookie-policy" eyebrow="Legal">
      <section aria-labelledby="storage-h" className="mt-16 max-w-3xl">
        <h2 id="storage-h" className="t-h3">What this website stores</h2>
        <div className="mt-5 rounded-2xl border border-line bg-card sm:overflow-x-auto">
          {/* Phones: each row stacks as a small card with its own labels, so nothing needs sideways scrolling. */}
          <table className="stack-table w-full text-left text-sm">
            <thead><tr className="border-b border-line text-muted"><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Purpose</th></tr></thead>
            <tbody>{STORAGE.map(([n, t, p]) => <tr key={n} className="border-b border-line last:border-0 align-top"><td data-label="Name" className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere]">{n}</td><td data-label="Type" className="px-4 py-3 sm:whitespace-nowrap">{t}</td><td data-label="Purpose" className="px-4 py-3 text-ink-2">{p}</td></tr>)}</tbody>
          </table>
        </div>
        <h2 className="t-h3 mt-12">Visitor analytics, if you allow it</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-ink-2">
          <li>Pages you open, time spent on each page, and actions such as starting a WhatsApp chat, finishing the Unlock Projects wizard or the Customize My Project form or sending an enquiry form (never the form contents).</li>
          <li>Device type (desktop, mobile or tablet), browser and operating system family — derived from your browser, then the raw browser string is discarded.</li>
          <li>The website or campaign that referred you (website name only) and, where our hosting provider supplies it, your country.</li>
        </ul>
        <p className="mt-4 text-ink-2">We do not store IP addresses, do not fingerprint devices, do not use advertising or third-party trackers, and do not combine analytics with enquiries you send. Visitor and session IDs are stored on our server only as one-way keyed hashes. Analytics older than about 13 months is deleted automatically.</p>
        <p className="mt-6"><CookieSettingsButton className="btn btn-ghost" /></p>
      </section>
    </ContentPage>
  );
}
