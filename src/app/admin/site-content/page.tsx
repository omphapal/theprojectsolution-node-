"use client";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api/client";
import MediaPicker from "@/components/admin/MediaPicker";
import { Confirm, Empty, Help, PageHead, Problem, Toast, unwrap, useFlash, when } from "@/components/admin/ui";

type Kind = "text" | "long" | "url" | "image" | "phone" | "email" | "date" | "choice";
type FieldDef = { name: string; label: string; kind: Kind; required?: boolean; max?: number; hint?: string; choices?: { v: string; label: string }[]; placeholder?: string };
type Row = { id: number; title: string; status: string; published: boolean; updatedAt?: string; content?: Record<string, string> };
type Section = { key: string; endpoint: string; label: string; one: string; intro: string; fields: FieldDef[]; preview: (v: Record<string, string>) => ReactNode };

const T = (name: string, label: string, max: number, extra: Partial<FieldDef> = {}): FieldDef => ({ name, label, kind: "text", max, ...extra });
const L = (name: string, label: string, max: number, extra: Partial<FieldDef> = {}): FieldDef => ({ name, label, kind: "long", max, ...extra });
const linkHint = "Starts with https:// or a page on this site such as /projects";

/** Mirrors the server's rules (ContentRules.java) so mistakes are caught before saving; the server checks again. */
const SECTIONS: Section[] = [
  {
    key: "announcements", endpoint: "/admin/announcements", label: "Announcement bar", one: "announcement",
    intro: "A short message in a strip at the top of every page, e.g. admissions or an offer. Up to 3 visible announcements are shown; set dates so old ones disappear by themselves.",
    fields: [L("text", "Message", 200, { required: true, placeholder: "Final-year project slots open for 2026–27" }), T("linkLabel", "Button text (optional)", 40, { placeholder: "Book a slot" }),
      { name: "linkUrl", label: "Button link (optional)", kind: "url", hint: linkHint, placeholder: "/custom-project" },
      { name: "tone", label: "Colour", kind: "choice", choices: [{ v: "info", label: "Calm (blue)" }, { v: "offer", label: "Offer (orange)" }, { v: "important", label: "Important (red)" }] },
      { name: "startsOn", label: "Show from (optional)", kind: "date" }, { name: "endsOn", label: "Hide after (optional)", kind: "date" }],
    preview: (v) => <div className={`rounded-lg px-4 py-2.5 text-center text-sm text-white ${v.tone === "important" ? "bg-red-700" : v.tone === "offer" ? "bg-ember" : "bg-navy"}`}>{v.text || "Your message"}{v.linkLabel && <span className="ml-2 underline">{v.linkLabel} →</span>}</div>,
  },
  {
    key: "promotions", endpoint: "/admin/promotions", label: "Promotions", one: "promotion",
    intro: "Cards shown on the homepage, e.g. a seasonal offer or a workshop. Up to 6 visible promotions are shown.",
    fields: [T("title", "Title", 120, { required: true }), L("text", "Short description", 400), { name: "image", label: "Picture (optional)", kind: "image" }, T("imageAlt", "Describe the picture (for blind visitors)", 200),
      T("linkLabel", "Button text (optional)", 40), { name: "linkUrl", label: "Button link (optional)", kind: "url", hint: linkHint }],
    preview: (v) => <div className="max-w-sm overflow-hidden rounded-2xl border border-line bg-white">{v.image && <img src={v.image} alt={v.imageAlt ?? ""} className="aspect-[16/9] w-full object-cover" />}<div className="p-4"><p className="font-semibold">{v.title || "Title"}</p>{v.text && <p className="mt-1 text-sm text-muted">{v.text}</p>}{v.linkLabel && <p className="mt-2 text-sm font-medium underline">{v.linkLabel}</p>}</div></div>,
  },
  {
    key: "faqs", endpoint: "/admin/faqs", label: "Questions & answers", one: "question",
    intro: "Shown on the homepage and the FAQ page.",
    fields: [T("question", "Question", 300, { required: true }), L("answer", "Answer", 3000, { required: true }), T("category", "Topic (optional)", 60)],
    preview: (v) => <details open className="rounded-xl border border-line bg-white p-4"><summary className="font-semibold">{v.question || "Question"}</summary><p className="mt-2 whitespace-pre-line text-sm">{v.answer}</p></details>,
  },
  {
    key: "testimonials", endpoint: "/admin/testimonials", label: "Student reviews", one: "review",
    intro: "Real words from real students, shown on the homepage. Only publish reviews the student agreed to share.",
    fields: [T("name", "Student name", 120, { required: true }), L("quote", "What they said", 800, { required: true }), T("role", "Course or college (optional)", 120), { name: "photo", label: "Photo (optional)", kind: "image" }],
    preview: (v) => <figure className="max-w-sm rounded-2xl border border-line bg-white p-5"><blockquote>“{v.quote || "Review"}”</blockquote><figcaption className="mt-3 text-sm text-muted">{v.name}{v.role ? `, ${v.role}` : ""}</figcaption></figure>,
  },
];

const SETTINGS: { title: string; fields: FieldDef[] }[] = [
  { title: "Homepage banner", fields: [T("heroEyebrow", "Small heading above the title", 80, { placeholder: "Engineering project lab" }), T("heroTitle", "Main heading", 160), L("heroLead", "Intro text", 400), { name: "heroImage", label: "Banner picture (optional)", kind: "image" },
    T("primaryCtaLabel", "Main button text", 40, { placeholder: "Request a project" }), { name: "primaryCtaUrl", label: "Main button link", kind: "url", hint: linkHint, placeholder: "/custom-project" },
    T("secondaryCtaLabel", "Second button text", 40, { placeholder: "Browse projects" }), { name: "secondaryCtaUrl", label: "Second button link", kind: "url", hint: linkHint, placeholder: "/projects" }] },
  { title: "Contact details", fields: [T("companyName", "Business name", 120), T("tagline", "Tagline", 200), { name: "whatsapp", label: "WhatsApp number", kind: "phone", hint: "With country code, e.g. +91 70304 64000. Every WhatsApp button on the site uses this." },
    { name: "phone", label: "Phone number", kind: "phone" }, { name: "email", label: "Email", kind: "email" }, L("address", "Address", 300), T("hours", "Working hours", 120, { placeholder: "Mon–Sat, 10am–7pm" }), T("replyNote", "Reply time note", 160, { placeholder: "We usually reply within a few hours" })] },
  { title: "Social media links", fields: [{ name: "instagram", label: "Instagram", kind: "url" }, { name: "youtube", label: "YouTube", kind: "url" }, { name: "linkedin", label: "LinkedIn", kind: "url" }, { name: "facebook", label: "Facebook", kind: "url" }] },
  { title: "Footer", fields: [L("footerNote", "Footer text", 300)] },
];

function check(fields: FieldDef[], v: Record<string, string>): Record<string, string> {
  const e: Record<string, string> = {};
  for (const f of fields) {
    const x = (v[f.name] ?? "").trim();
    if (!x) { if (f.required) e[f.name] = "Please fill this in."; continue; }
    if (f.max && x.length > f.max) e[f.name] = `Keep it under ${f.max} characters.`;
    else if ((f.kind === "url" || f.kind === "image") && !(/^https:\/\/[^\s]+$/i.test(x) || (/^\/[^/\\\s]/.test(x) && !/[<>"']/.test(x)) || (f.kind === "url" && /^(mailto|tel):[^\s]+$/i.test(x)))) e[f.name] = "Use a link starting with https:// or a page on this site like /projects.";
    else if (f.kind === "phone" && !/^\d{10,15}$/.test(x.replace(/[\s()+-]/g, ""))) e[f.name] = "Enter 10 to 15 digits.";
    else if (f.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x)) e[f.name] = "This doesn't look like an email address.";
  }
  if (v.startsOn && v.endsOn && v.endsOn < v.startsOn) e.endsOn = "The end date must be on or after the start date.";
  return e;
}

function Input({ f, value, error, onChange }: { f: FieldDef; value: string; error?: string; onChange: (v: string) => void }) {
  const id = `f-${f.name}`;
  const common = { id, value, "aria-invalid": !!error || undefined, "aria-describedby": error || f.hint ? `${id}-d` : undefined, className: "field" };
  return (
    <div className={f.kind === "long" || f.kind === "image" ? "md:col-span-2" : ""}>
      <label htmlFor={id} className="label">{f.label}{f.required && <span className="text-red-700"> *</span>}</label>
      {f.kind === "long" ? <textarea {...common} rows={3} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
        : f.kind === "choice" ? <select {...common} onChange={(e) => onChange(e.target.value)}><option value="">Default</option>{f.choices?.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}</select>
        : f.kind === "image" ? <MediaPicker value={value} onChange={(url) => onChange(url)} folder="Website" />
        : <input {...common} type={f.kind === "date" ? "date" : f.kind === "email" ? "email" : f.kind === "phone" ? "tel" : "text"} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />}
      {(error || f.hint) && <p id={`${id}-d`} className={`mt-1 text-xs ${error ? "text-red-700" : "text-muted"}`}>{error ?? f.hint}</p>}
    </div>
  );
}

export default function SiteContentPage() {
  const [tab, setTab] = useState("settings");
  const tabs = [{ key: "settings", label: "Homepage & contact" }, ...SECTIONS.map((s) => ({ key: s.key, label: s.label }))];
  return (
    <section>
      <PageHead title="Website content" lead="Change what visitors see without touching code. Changes go live when you make them visible; the website updates within about 5 minutes." />
      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Content sections">
        {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`min-h-11 rounded-full px-4 text-sm font-medium ${tab === t.key ? "bg-navy text-white" : "bg-white"}`}>{t.label}</button>)}
      </div>
      <div className="mt-5" role="tabpanel">{tab === "settings" ? <SettingsEditor /> : <ListEditor key={tab} s={SECTIONS.find((x) => x.key === tab)!} />}</div>
    </section>
  );
}

function SettingsEditor() {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null); const [tone, setTone] = useState<"ok" | "error">("ok"); const flash = useFlash();
  const q = useQuery({ queryKey: ["admin", "cms", "settings"], queryFn: () => unwrap(api.get<{ items: Row[] }>("/admin/settings?pageSize=1")) });
  const record = q.data?.items[0];
  const [v, setV] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  useEffect(() => { if (record?.content) setV(Object.fromEntries(Object.entries(record.content).filter(([, x]) => typeof x === "string")) as Record<string, string>); }, [record]);
  const all = useMemo(() => SETTINGS.flatMap((g) => g.fields), []);
  const save = useMutation({
    mutationFn: async () => {
      const body = Object.fromEntries(all.map((f) => [f.name, (v[f.name] ?? "").trim()]));
      if (!record) {
        const created = await unwrap(api.post<Row>("/admin/settings", body));
        return unwrap(api.patch(`/admin/settings/${created.id}/publish`, { published: true }));
      }
      await unwrap(api.put(`/admin/settings/${record.id}`, { ...body, confirm: true }));
      if (!record.published) await unwrap(api.patch(`/admin/settings/${record.id}/publish`, { published: true }));
    },
    onSuccess: () => { setConfirming(false); qc.invalidateQueries({ queryKey: ["admin", "cms", "settings"] }); setTone("ok"); flash(setToast, "Saved. The website will show the change within about 5 minutes."); },
    onError: (e) => { setConfirming(false); setTone("error"); flash(setToast, `Not saved: ${(e as Error).message}`); },
  });
  function submit(e: FormEvent) { e.preventDefault(); const errs = check(all, v); setErrors(errs); if (Object.keys(errs).length === 0) setConfirming(true); }

  if (q.isError) return <Problem error={q.error} what="load the website settings" />;
  if (q.isLoading) return <p className="text-muted">Loading…</p>;
  return (
    <form onSubmit={submit} noValidate>
      <Help>Leave a box empty to keep the website's built-in text for it. The WhatsApp number and contact details are used on every page, so check them carefully before saving.</Help>
      {SETTINGS.map((g) => (
        <fieldset key={g.title} className="mt-5 rounded-2xl bg-white p-5"><legend className="sr-only">{g.title}</legend><h2 className="text-lg font-semibold">{g.title}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">{g.fields.map((f) => <Input key={f.name} f={f} value={v[f.name] ?? ""} error={errors[f.name]} onChange={(x) => setV({ ...v, [f.name]: x })} />)}</div>
        </fieldset>
      ))}
      <div className="sticky bottom-0 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 p-4 backdrop-blur">
        <p className="text-sm text-muted">{record?.updatedAt ? `Last saved ${when(record.updatedAt)}` : "Not saved yet: the website uses its built-in text."}</p>
        <button className="btn btn-dark !min-h-12 px-6" disabled={save.isPending}>Save changes</button>
      </div>
      {Object.keys(errors).length > 0 && <p role="alert" className="mt-3 text-sm text-red-700">Please fix the highlighted boxes.</p>}
      <Confirm open={confirming} title="Update the live website?" confirmLabel="Yes, update the website" busy={save.isPending} onConfirm={() => save.mutate()} onCancel={() => setConfirming(false)}>
        These details appear on every page of the website, including the WhatsApp buttons.
      </Confirm>
      <Toast message={toast} tone={tone} />
    </form>
  );
}

function ListEditor({ s }: { s: Section }) {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null); const [tone, setTone] = useState<"ok" | "error">("ok"); const flash = useFlash();
  const say = (m: string, t: "ok" | "error" = "ok") => { setTone(t); flash(setToast, m); };
  const key = ["admin", "cms", s.key];
  const q = useQuery({ queryKey: key, queryFn: () => unwrap(api.get<{ items: Row[] }>(`${s.endpoint}?pageSize=100`)) });
  const rows = (q.data?.items ?? []).filter((r) => r.status !== "ARCHIVED");
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [publishNow, setPublishNow] = useState(true);
  const [pending, setPending] = useState<{ row: Row; action: "show" | "hide" | "remove" } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  function startEdit(r: Row | "new") { setEditing(r); setErrors({}); setV(r === "new" ? {} : (r.content ?? {})); setPublishNow(r === "new" ? true : r.published); }
  const save = useMutation({
    mutationFn: async () => {
      const body = Object.fromEntries(s.fields.map((f) => [f.name, (v[f.name] ?? "").trim()]));
      const row = editing === "new" ? await unwrap(api.post<Row>(s.endpoint, body)) : await unwrap(api.put<Row>(`${s.endpoint}/${(editing as Row).id}`, body));
      if (publishNow !== row.published) await unwrap(api.patch(`${s.endpoint}/${row.id}/publish`, { published: publishNow }));
    },
    onSuccess: () => { setEditing(null); refresh(); say(publishNow ? "Saved and visible on the website" : "Saved as a draft (not visible)"); },
    onError: (e) => say(`Not saved: ${(e as Error).message}`, "error"),
  });
  const act = useMutation({
    mutationFn: async ({ row, action }: { row: Row; action: "show" | "hide" | "remove" }) => action === "remove" ? unwrap(api.del(`${s.endpoint}/${row.id}`)) : unwrap(api.patch(`${s.endpoint}/${row.id}/publish`, { published: action === "show" })),
    onSuccess: (_d, { action }) => { setPending(null); refresh(); say(action === "remove" ? "Removed from the website" : action === "show" ? "Now visible on the website" : "Hidden from the website"); },
    onError: (e) => { setPending(null); say(`Not changed: ${(e as Error).message}`, "error"); },
  });
  function submit(e: FormEvent) { e.preventDefault(); const errs = check(s.fields, v); setErrors(errs); if (!Object.keys(errs).length) save.mutate(); }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3"><p className="max-w-2xl text-sm text-muted">{s.intro}</p>{!editing && <button type="button" className="btn btn-dark !min-h-11" onClick={() => startEdit("new")}><Plus size={17} aria-hidden /> Add {s.one}</button>}</div>
      {editing && (
        <form onSubmit={submit} noValidate className="mt-4 grid gap-5 rounded-2xl bg-white p-5 lg:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="text-lg font-semibold">{editing === "new" ? `New ${s.one}` : `Edit ${s.one}`}</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">{s.fields.map((f) => <Input key={f.name} f={f} value={v[f.name] ?? ""} error={errors[f.name]} onChange={(x) => setV({ ...v, [f.name]: x })} />)}</div>
            <label className="mt-5 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} /> Make visible on the website</label>
            <div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-dark !min-h-11" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</button><button type="button" className="btn btn-ghost !min-h-11" onClick={() => setEditing(null)}>Cancel</button></div>
          </div>
          <div><p className="label">Preview</p><div className="rounded-2xl bg-paper-2 p-4">{s.preview(v)}</div></div>
        </form>
      )}
      {q.isError && <Problem error={q.error} what={`load ${s.label.toLowerCase()}`} />}
      {q.isLoading && <p className="mt-4 text-muted">Loading…</p>}
      {q.data && rows.length === 0 && !editing && <div className="mt-4"><Empty title={`No ${s.label.toLowerCase()} yet`}>Use “Add {s.one}” to create the first one. It stays hidden until you make it visible.</Empty></div>}
      <ul className="mt-4 space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3">
            <div className="min-w-0"><p className="font-medium [overflow-wrap:anywhere]">{r.title}</p><p className="text-xs text-muted"><span className={`mr-2 inline-block rounded-full px-2 py-0.5 ${r.published ? "bg-moss/10 text-moss" : "bg-paper-2"}`}>{r.published ? "Visible" : "Hidden (draft)"}</span>{r.content?.endsOn && `Until ${r.content.endsOn} · `}Updated {when(r.updatedAt)}</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost !min-h-10" onClick={() => startEdit(r)}><Pencil size={15} aria-hidden /> Edit</button>
              <button type="button" className="btn btn-ghost !min-h-10" onClick={() => setPending({ row: r, action: r.published ? "hide" : "show" })}>{r.published ? <><EyeOff size={15} aria-hidden /> Hide</> : <><Eye size={15} aria-hidden /> Make visible</>}</button>
              <button type="button" className="btn btn-ghost !min-h-10 text-red-800" onClick={() => setPending({ row: r, action: "remove" })}><Trash2 size={15} aria-hidden /> Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <Confirm open={!!pending} danger={pending?.action === "remove"} busy={act.isPending} onCancel={() => setPending(null)} onConfirm={() => pending && act.mutate(pending)}
        title={pending?.action === "remove" ? `Remove this ${s.one}?` : pending?.action === "show" ? "Make this visible on the website?" : "Hide this from the website?"}
        confirmLabel={pending?.action === "remove" ? "Remove" : pending?.action === "show" ? "Make visible" : "Hide"}>
        {pending?.action === "remove" ? "It disappears from the website and from this list. A copy is kept in the database in case you need it back." : `“${pending?.row.title}”`}
      </Confirm>
      <Toast message={toast} tone={tone} />
    </div>
  );
}
