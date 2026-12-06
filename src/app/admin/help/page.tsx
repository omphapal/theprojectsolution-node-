import Link from "next/link";

const TOPICS: { q: string; a: React.ReactNode }[] = [
  { q: "A student sent a project request. What do I do?", a: <>Open <Link className="underline" href="/admin/requests">Project requests</Link> and click the request. Read what they need, press <b>Message on WhatsApp</b> to contact them, then change the status to <b>Under review</b>. Write anything you agreed in <b>Private notes</b>, and set a <b>Follow-up reminder</b> if you need to call back.</> },
  { q: "What do the request statuses mean?", a: <><b>New</b>: nobody has looked yet. <b>Under review</b>: you are reading it. <b>Requirements clarification</b>: waiting for the student to answer. <b>In progress</b>: work has started. <b>Completed</b>: delivered. <b>Rejected</b>: you will not take it. Each change is saved in the request&rsquo;s history.</> },
  { q: "How do I add a project to the website?", a: <>Go to <Link className="underline" href="/admin/projects">Website projects</Link> and press <b>Add new project</b>. Fill in the title, descriptions and domain, choose a main picture, then save. It stays a draft until you press <b>Make visible on website</b>. To take it off the website later, press <b>Hide from website</b>, or <b>Remove project</b> to move it out of the way (it can be restored).</> },
  { q: "How do I change the homepage text, WhatsApp number or contact details?", a: <>Go to <Link className="underline" href="/admin/site-content">Website content</Link> → <b>Homepage &amp; contact</b>, change the boxes, and press <b>Save changes</b>. You will be asked to confirm. The website shows the change within about 5 minutes. Empty boxes keep the built-in text.</> },
  { q: "How do I show an offer or notice at the top of the website?", a: <>Website content → <b>Announcement bar</b> → <b>Add announcement</b>. Set &ldquo;Hide after&rdquo; so it disappears by itself when the offer ends.</> },
  { q: "How do I add pictures?", a: <>Go to <Link className="underline" href="/admin/media">Images</Link> and press <b>Upload pictures</b>. Large pictures are made smaller automatically. You can also upload straight from the project and content forms with <b>Choose image</b>. A picture that is in use cannot be removed without a warning.</> },
  { q: "Does the website send WhatsApp messages or emails automatically?", a: <>No. Notifications appear only in this dashboard. When you press a WhatsApp button here, WhatsApp opens with a short greeting and <b>you</b> press send. Automatic messages would need a WhatsApp Business or email service to be set up first.</> },
  { q: "Why are visitor numbers lower than I expected?", a: <>Visitors are only counted when they accept analytics in the cookie banner, and the website never identifies a visitor by their IP address or device. Requests, leads and messages are always exact.</> },
  { q: "A student asked us to delete or correct their details.", a: <>Open <Link className="underline" href="/admin/leads">Students &amp; leads</Link>, find the student and open them. Use <b>Correct details</b> to fix their name, email or college, or <b>Delete this student&rsquo;s data</b> to erase them and everything linked to them. Both are recorded in the audit history.</> },
  { q: "How do I sign in?", a: <>Choose <b>Continue with Google</b> on the sign-in page and pick the Google account the owner authorized. If you see &ldquo;Access denied&rdquo;, that Google account is not on the list: ask the owner to add it.</> },
  { q: "How do I give someone access, change their role or remove them?", a: <>Only the owner can. Open <Link className="underline" href="/admin/settings/accounts">Settings → Authorized accounts</Link>, enter their Google email and choose <b>Admin</b> (website and customer work) or <b>Developer</b> (technical status only). Use the role menu to change it, <b>Disable</b> to pause access, or <b>Remove</b> to revoke it. Changes apply on their next click.</> },
  { q: "How do I get to a page quickly?", a: <>Press <b>Ctrl + K</b> (or <b>⌘ K</b> on a Mac), type part of the page name, for example &ldquo;images&rdquo; or &ldquo;password&rdquo;, and press Enter.</> },
  { q: "Where are the technical tools?", a: <>Under <b>Advanced tools</b> at the bottom of the menu: catalogue import, live visitors, the database explorer and the audit history. You rarely need them for everyday work.</> },
];

export default function HelpPage() {
  return (
    <section className="max-w-3xl">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Help</h1>
      <p className="mt-1.5 text-muted">Short answers to everyday questions.</p>
      <div className="mt-6 space-y-3">
        {TOPICS.map((t) => (
          <details key={t.q} className="group rounded-2xl bg-white p-5 open:shadow-sm">
            <summary className="cursor-pointer list-none text-lg font-medium">{t.q}</summary>
            <p className="mt-3 leading-relaxed text-ink-2">{t.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
