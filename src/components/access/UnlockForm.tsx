"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, Layers, MessageCircleQuestion, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { track } from "@/lib/analytics";
import ProjectVisual from "@/components/projects/ProjectVisual";
import { TRACKS, trackOf, type Visual } from "@/lib/catalogue";
import { NAME_MESSAGE, isValidName } from "@/lib/lead-rules";

/**
 * The one short form behind the catalogue gate.
 *
 * - project mode: on a project page. Records interest in that project (POST /leads/interest).
 * - catalogue mode: on any project list. Records the domain being explored (POST /leads/catalogue).
 * Either way the server stores the lead first and only then issues the HttpOnly session that unlocks every project.
 * Nothing is unlocked, and no success is shown, unless the server confirms the save.
 */
export type Prefill = { name?: string; mobile?: string; course?: string; email?: string; college?: string; academicYear?: string };
export type ProjectRef = { slug: string; title: string; domain: string; visual: Visual };
export type UnlockTarget =
  | { type: "project"; project: ProjectRef }
  | { type: "catalogue"; domain?: string; total: number; domains: Record<string, number> };

const COURSES = ["BE / BTech", "Diploma", "BCA", "MCA", "MTech / ME", "BSc / MSc", "Other"];
const YEARS = ["2nd year", "3rd year", "Final year", "Passed out"];

type Values = Prefill & { requirements?: string; consent?: boolean; shareActivity?: boolean; website?: string; domain?: string };

export default function UnlockForm({ target, prefill, onClose, onSaved, onDone, onForget, titleId = "gate-title" }: {
  target: UnlockTarget; prefill: Prefill | null; onClose: () => void; onSaved: () => Promise<boolean>; onDone: () => void; onForget: () => Promise<void>; titleId?: string;
}) {
  const catalogue = target.type === "catalogue";
  const [done, setDone] = useState<null | { ref: string; unlocked: boolean }>(null);
  const id = useId();
  const started = useRef(Date.now());
  const known = !!prefill?.name;
  const [editing, setEditing] = useState(!known);
  const startDomain = catalogue && target.domain && TRACKS[target.domain] ? target.domain : "";
  const [values, setValues] = useState<Values>({ ...prefill, consent: known, domain: startDomain });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [message, setMessage] = useState("");
  useEffect(() => { setValues((v) => ({ ...prefill, requirements: v.requirements, domain: v.domain, consent: !!prefill?.name || v.consent })); setEditing(!prefill?.name); }, [prefill]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((x) => { const n = { ...x }; delete n[k]; return n; });
  };

  function validate() {
    const e: Record<string, string> = {};
    if (catalogue && !values.domain) e.domain = "Choose the domain you are interested in.";
    if (!isValidName(values.name)) e.name = NAME_MESSAGE;
    if (!values.mobile || values.mobile.replace(/\D/g, "").length < 10) e.mobile = "Enter your 10-digit mobile/WhatsApp number.";
    if (!values.course || values.course.trim().length < 2) e.course = "Choose or enter your course.";
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) e.email = "Enter a valid email or leave it empty.";
    if (!values.consent) e.consent = catalogue ? "Please agree so we can contact you about your project." : "Please agree so we can contact you about this project.";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) { if (e.name || e.mobile || e.course || e.email) setEditing(true); return; }
    setStatus("sending"); setMessage("");
    const contact = {
      name: values.name, mobile: values.mobile, course: values.course, email: values.email || undefined, college: values.college || undefined,
      academicYear: values.academicYear || undefined, requirements: values.requirements || undefined, consent: !!values.consent,
      shareActivity: values.shareActivity === true ? true : undefined, website: values.website ?? "", elapsedMs: Date.now() - started.current,
    };
    const res = catalogue
      ? await api.post<{ referenceId: string }>("/leads/catalogue", { ...contact, domain: values.domain, sourcePath: `${location.pathname}${location.search}`.slice(0, 255) })
      : await api.post<{ referenceId: string }>("/leads/interest", { ...contact, projectSlug: target.project.slug, sourcePath: `/projects/${target.project.slug}` });
    if (res.ok) {
      // Saved in the database. The readable content is fetched from the server, which only answers now that the lead exists.
      track("enquiry_submit", catalogue ? `catalogue-unlock:${values.domain}` : "project-interest");
      const unlocked = await onSaved();
      setStatus("idle"); setDone({ ref: res.data.referenceId, unlocked });
      return;
    }
    const fe = (res.body as { fieldErrors?: Record<string, string> } | undefined)?.fieldErrors;
    if (fe) { setErrors(fe); if (fe.name || fe.mobile || fe.course || fe.email) setEditing(true); }
    setStatus("error");
    setMessage(res.status === 429 ? "Too many requests from this network. Please try again later or message us on WhatsApp." : res.status === 0 || res.status >= 500 ? "We couldn't reach the server, so nothing was saved and nothing is unlocked yet. Check your connection and try again, or message us on WhatsApp." : fe ? "Please correct the highlighted fields." : res.error);
  }

  const required = [
    ...(catalogue ? [!!values.domain] : []),
    isValidName(values.name),
    !!values.mobile && values.mobile.replace(/\D/g, "").length >= 10,
    !!values.course && values.course.trim().length >= 2,
    !!values.consent,
  ];
  const complete = required.filter(Boolean).length;

  if (done) return <Confirmation target={target} reference={done.ref} unlocked={done.unlocked} onDone={onDone} titleId={titleId} />;

  const field = (k: keyof Values, label: string, input: React.ReactNode, optional?: boolean) => (
    <div className="min-w-0">
      <label htmlFor={`${id}-${k}`} className="label">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {input}
      {errors[k] && <p id={`${id}-${k}-err`} role="alert" className="err">{errors[k]}</p>}
    </div>
  );
  const common = (k: string) => ({ id: `${id}-${k}`, name: k, "aria-invalid": errors[k] ? true : undefined, "aria-describedby": errors[k] ? `${id}-${k}-err` : undefined, className: "field" });
  const total = catalogue ? target.total : 0;

  return (
    <form onSubmit={submit} noValidate className="relative">
      <div className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-7">
        <div className="min-w-0">
          <p className="t-kicker">{catalogue ? "Free access · about 30 seconds" : "Project enquiry"}</p>
          <h2 id={titleId} className="t-h3 mt-2 !text-[1.45rem] [overflow-wrap:anywhere]">
            {catalogue ? (known ? "Confirm your details to unlock every project" : <>Unlock all {total} projects</>) : known ? "Confirm your details" : "Tell us who you are to see the full project"}
          </h2>
          {catalogue && <p className="mt-1.5 text-sm text-ink-2">One short form opens every domain: names, full details, technology stack and viva questions.</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line-strong hover:border-ink"><X size={18} aria-hidden /></button>
      </div>

      <div className="space-y-4 p-5 sm:p-7">
        {catalogue ? (
          <>
            <ul className="grid grid-cols-3 gap-2 text-center" aria-label="What you unlock">
              {[[Layers, `${total}`, "projects & ideas"], [BookOpenCheck, "Full", "details & stack"], [MessageCircleQuestion, "Viva", "questions"]].map(([Icon, big, small]) => {
                const I = Icon as typeof Layers;
                return (
                  <li key={small as string} className="min-w-0 rounded-2xl border border-line bg-paper px-2 py-3">
                    <I size={17} className="mx-auto text-violet" aria-hidden />
                    <span className="mt-1 block font-display text-lg font-bold leading-none">{big as string}</span>
                    <span className="mt-1 block text-[0.72rem] leading-tight text-muted">{small as string}</span>
                  </li>
                );
              })}
            </ul>
            <fieldset className="min-w-0" aria-describedby={errors.domain ? `${id}-domain-err` : undefined}>
              <legend className="label">Which domain are you exploring?</legend>
              <div className="flex flex-wrap gap-2">
                {[...Object.values(TRACKS).filter((t) => (target.domains[t.key] ?? 0) > 0).map((t) => ({ v: t.key, label: t.short, n: target.domains[t.key], color: t.color })), { v: "any", label: "Not sure yet", n: undefined, color: undefined }].map((o) => (
                  <label key={o.v} className={`chip cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet ${values.domain === o.v ? "!border-violet !bg-violet-soft font-semibold" : ""}`}>
                    <input type="radio" name="domain" value={o.v} checked={values.domain === o.v} onChange={set("domain")} className="sr-only" />
                    {o.color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: o.color }} aria-hidden />}
                    {o.label}{o.n !== undefined && <span className="t-meta text-muted">{o.n}</span>}
                  </label>
                ))}
              </div>
              {errors.domain && <p id={`${id}-domain-err`} role="alert" className="err">{errors.domain}</p>}
            </fieldset>
          </>
        ) : (
          <div className="gate-project flex min-w-0 items-center gap-3.5 rounded-2xl border border-line bg-paper p-3 min-[400px]:p-2.5 min-[400px]:pr-4">
            <span className="relative hidden h-14 w-[5.5rem] shrink-0 overflow-hidden rounded-xl min-[400px]:block" aria-hidden><ProjectVisual slug={target.project.slug} domain={target.project.domain} visual={target.project.visual} /></span>
            <span className="min-w-0">
              <span className="t-meta block text-muted">Selected project · {trackOf(target.project.domain).label}</span>
              <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{target.project.title}</span>
            </span>
          </div>
        )}
        <div aria-live="polite">
          <div className="flex items-center justify-between text-xs text-muted"><span>Required details</span><span>{complete} of {required.length}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Required details completed" aria-valuemin={0} aria-valuemax={required.length} aria-valuenow={complete}>
            <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-violet),var(--color-ember))] transition-[width] duration-500 ease-out" style={{ width: `${(complete / required.length) * 100}%` }} />
          </div>
        </div>
        {known && !editing ? (
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-sm text-ink-2">{catalogue ? "We’ll use the details you gave before:" : "We’ll record your interest in this project using the details you gave before:"}</p>
            <p className="mt-2 font-semibold [overflow-wrap:anywhere]">{values.name} · {values.mobile}</p>
            <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">{[values.course, values.college, values.academicYear].filter(Boolean).join(" · ")}</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <button type="button" className="link" onClick={() => setEditing(true)}>Edit details</button>
              <button type="button" className="link" onClick={() => void onForget()}>Not you? Use different details</button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Full name", <input {...common("name")} autoComplete="name" value={values.name ?? ""} onChange={set("name")} />)}
            {field("mobile", "WhatsApp / mobile number", <input {...common("mobile")} type="tel" inputMode="tel" autoComplete="tel" placeholder="10-digit number" value={values.mobile ?? ""} onChange={set("mobile")} />)}
            {field("course", "Course or degree", <><input {...common("course")} list={`${id}-courses`} placeholder="e.g. BE Computer" value={values.course ?? ""} onChange={set("course")} /><datalist id={`${id}-courses`}>{COURSES.map((c) => <option key={c} value={c} />)}</datalist></>)}
            {field("email", "Email", <input {...common("email")} type="email" autoComplete="email" value={values.email ?? ""} onChange={set("email")} />, true)}
            {field("college", "College", <input {...common("college")} autoComplete="organization" value={values.college ?? ""} onChange={set("college")} />, true)}
            {field("academicYear", "Academic year", <select {...common("academicYear")} value={values.academicYear ?? ""} onChange={set("academicYear")}><option value="">Select</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</select>, true)}
          </div>
        )}
        {field("requirements", catalogue ? "What kind of project are you looking for?" : "Anything specific you need?", <textarea {...common("requirements")} rows={2} maxLength={2000} placeholder={catalogue ? "Topic, technology, deadline, college guidelines…" : "College guidelines, changes you want, deadline…"} value={values.requirements ?? ""} onChange={set("requirements")} />, true)}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" name="website" value={values.website ?? ""} onChange={set("website")} /></label></div>
        <div>
          <label className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-violet)]" checked={!!values.consent} onChange={set("consent")} aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? `${id}-consent-err` : undefined} />
            <span>I agree that The Project Solution may contact me on WhatsApp/phone about {catalogue ? "my project" : "this project"}. Details are stored securely and used only for this enquiry — see the <Link href="/privacy-policy" className="link" target="_blank">privacy policy</Link>.</span>
          </label>
          {errors.consent && <p id={`${id}-consent-err`} role="alert" className="err">{errors.consent}</p>}
          <label className="mt-3 flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-violet)]" checked={!!values.shareActivity} onChange={set("shareActivity")} />
            <span><span className="font-medium text-ink">Optional:</span> let the team see which projects I open, so they can suggest similar ones. You can turn this off any time in <Link href="/privacy-policy#your-choices" className="link" target="_blank">Your choices</Link>.</span>
          </label>
        </div>
        {status === "error" && <p role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#8c1d16]">{message}</p>}
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck size={15} aria-hidden className="shrink-0" />No spam. We never share your number.</p>
        <button type="submit" className="btn btn-primary" disabled={status === "sending"} aria-busy={status === "sending" || undefined}>
          {status === "sending" ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />Saving securely…</>
            : catalogue ? (known && !editing ? "Confirm and unlock" : "Unlock all projects")
            : known && !editing ? "Confirm and view details" : "View full details"}
        </button>
      </div>
    </form>
  );
}

/** Shown only after the server confirmed the submission was stored. */
function Confirmation({ target, reference, unlocked, onDone, titleId }: { target: UnlockTarget; reference: string; unlocked: boolean; onDone: () => void; titleId: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, []);
  const catalogue = target.type === "catalogue";
  return (
    <div className="gate-confirm relative overflow-hidden p-6 text-center sm:p-10" role="status">
      <svg viewBox="0 0 64 64" className="gate-check mx-auto h-16 w-16" aria-hidden>
        <circle cx="32" cy="32" r="29" fill="none" stroke="var(--color-moss)" strokeWidth="3" className="gate-check-ring" />
        <path d="M20 33l8 8 16-18" fill="none" stroke="var(--color-moss)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="gate-check-tick" />
      </svg>
      <h2 id={titleId} className="t-h3 mt-5 !text-[1.5rem]">{!unlocked ? "Your enquiry is saved" : catalogue ? "All projects unlocked" : "Full details unlocked"}</h2>
      <p className="mx-auto mt-3 max-w-md text-ink-2">
        {catalogue
          ? <>Every domain is open on this device: all {target.total} projects and ideas with their full details. A mentor will also reply on WhatsApp.</>
          : <>We&rsquo;ve recorded your interest in <strong className="text-ink [overflow-wrap:anywhere]">{target.project.title}</strong> and will reply on WhatsApp. Every other project is unlocked too.</>}
      </p>
      {reference && <p className="t-meta mt-3 text-muted">Reference {reference}</p>}
      {!unlocked && <p className="mx-auto mt-3 max-w-md text-sm text-ink-2">The projects couldn&rsquo;t be loaded just now. Refresh the page in a moment, or ask on WhatsApp.</p>}
      <button ref={btn} type="button" className="btn btn-primary mt-7" onClick={onDone}>{!unlocked ? "Close" : catalogue ? "Show the projects" : "View full details"}</button>
    </div>
  );
}
