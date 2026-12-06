import Link from "next/link";
import ContentPage from "@/components/ui/ContentPage";
import YourChoices from "@/components/privacy/YourChoices";
import { meta } from "@/lib/seo";
export const metadata = meta({ title: "Privacy Policy", description: "How The Project Solution collects, uses and protects your personal information.", path: "/privacy-policy" });

/**
 * Admin-managed policy text first (ContentPage), then a factual notice for the enquiry forms,
 * written from the implementation (LeadService, LeadRetention) so it cannot drift from the code.
 */
export default function Page() {
  return (
    <ContentPage slug="privacy-policy" title="Privacy Policy" path="/privacy-policy" eyebrow="Legal">
      <section aria-labelledby="enquiry-privacy-h" className="mt-16 max-w-3xl">
        <h2 id="enquiry-privacy-h" className="t-h3">Project enquiries and full project details</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-ink-2">
          <li><strong className="text-ink">What we collect:</strong> your name, WhatsApp/mobile number and course; optionally your email, college, academic year and requirements; and which project you asked about. We do not ask for sensitive personal data and you should not include it.</li>
          <li><strong className="text-ink">Why:</strong> to reply to your enquiry, send project information and prepare a proposal. Submitting the form is also what unlocks a project&rsquo;s full details on this website.</li>
          <li><strong className="text-ink">Who can see it:</strong> only our signed-in administrators. Every view, status change and export is recorded in an audit log. We never sell or share your details, and admin notifications contain no personal data.</li>
          <li><strong className="text-ink">This browser:</strong> an HttpOnly cookie (<code>tps_lead</code>) holds a random token; your details are not stored in the browser. Use “Not you? Use different details” in the form to remove it from this device.</li>
          <li><strong className="text-ink">Projects you open:</strong> recorded against your details only if you separately tick &ldquo;let the team see which projects I open&rdquo;. It is off unless you choose it, and you can turn it off below, which also deletes that history.</li>
          <li><strong className="text-ink">Visitors who have not left details:</strong> are never identified. We do not look up names or numbers from IP addresses or devices, and we do not record what you type into forms until you send them.</li>
          <li><strong className="text-ink">How long:</strong> enquiries are deleted automatically after two years without activity. To see, correct or delete your data sooner, <Link href="/contact" className="link">contact us</Link>.</li>
        </ul>
      </section>
      <section aria-labelledby="security-privacy-h" className="mt-12 max-w-3xl">
        <h2 id="security-privacy-h" className="t-h3">Security, hosting and backups</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-ink-2">
          <li><strong className="text-ink">Essential vs optional:</strong> security measures and the cookies marked essential in the <Link href="/cookie-policy" className="link">Cookie Policy</Link> are needed to run the site safely. Visitor analytics is optional and only starts after you accept it; you can change your choice at any time.</li>
          <li><strong className="text-ink">Security logs:</strong> to stop abuse such as repeated form submissions or sign-in attempts, our server counts requests per network. When a limit is reached it notes the time, the form and a shortened network address (for example 203.0.113.0/24, never your full address); these notes are kept in memory for at most 24 hours. Our web server&rsquo;s access log (address, time, page and browser, without form contents) is rotated automatically and used only for security and troubleshooting.</li>
          <li><strong className="text-ink">Providers:</strong> the website runs on a rented server. A network security provider (Cloudflare) may sit in front of it to block attacks; it processes your IP address and request for that purpose only. Administrators may sign in with Google; visitors never need a Google account.</li>
          <li><strong className="text-ink">Backups:</strong> the database and uploaded files are backed up nightly in encrypted form and kept for up to 12 months, so something deleted from the live site disappears from backups within that time. Backups are used only to recover from failures.</li>
          <li><strong className="text-ink">Your requests:</strong> to access, correct or delete your information, or to raise a concern about how it is handled, <Link href="/contact" className="link">contact us</Link>.</li>
        </ul>
      </section>
      <section id="your-choices" aria-labelledby="choices-h" className="mt-12 max-w-3xl scroll-mt-28">
        <h2 id="choices-h" className="t-h3">Your choices</h2>
        <YourChoices />
      </section>
    </ContentPage>
  );
}
