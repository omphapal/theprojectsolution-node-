"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Pencil, Plus, Send, ShieldCheck, X } from "lucide-react";
import GitHubRepoField from "@/components/customize/GitHubRepoField";
import FileDropzone, { type PickedFile } from "@/components/customize/FileDropzone";
import WhatsAppFallback from "@/components/whatsapp/WhatsAppFallback";
import { api, isUnavailable, uploadForm } from "@/lib/api/client";
import { track } from "@/lib/analytics";
import { DOMAIN_OPTIONS, techOptionsFor } from "@/lib/finder";
import { NAME_MESSAGE, isValidName } from "@/lib/lead-rules";
import { requestMessage } from "@/lib/whatsapp";
import { BUDGETS, CUSTOM_DELIVERABLES, HARDWARE_STATUS, MAX_FILES, SUMMARY_SECTIONS, TIMEFRAMES, githubRepoError, type RepoInspection } from "@/lib/customize";

/**
 * "Request a project": four short steps and a review.
 *
 *  1. About the project: name, description, category.
 *  2. Domain and technology (suggestions follow the chosen domain).
 *  3. Requirements: starting point, GitHub, services, extra requirements, deadline, budget, hardware (hardware domains
 *     only) and reference files. All optional.
 *  4. Contact: name, WhatsApp, optional email and website, consent.
 *  Review: everything on one screen with "Edit" links, then Submit.
 *
 * Typing is kept in a draft on this device (never the files), so going back, reloading or a failed save loses nothing.
 * Success is shown only after the server confirms it stored the request and returns its reference.
 */
type Fields = {
  projectName: string; idea: string; category: string; domain: string; technologies: string[]; startingPoint: "" | "scratch" | "existing"; githubUrl: string;
  services: string[]; requirements: string; deadline: string; budget: string; hardware: string; name: string; mobile: string; email: string; websiteUrl: string; consent: boolean; fax: string;
};
type Saved = { referenceId: string; duplicate?: boolean; summary?: Record<string, string[]>; files?: { name: string; kind: string; sizeBytes: number }[]; repository?: { status: string; message: string } };

/** Must match CustomRequestController.CATEGORIES. */
export const REQUEST_CATEGORIES = ["Final-year project", "Mini project", "Major project", "Research / IEEE paper", "Internship project", "Hackathon or competition", "Personal or startup idea", "Other"];
const EMPTY: Fields = {
  projectName: "", idea: "", category: "", domain: "", technologies: [], startingPoint: "", githubUrl: "", services: [], requirements: "", deadline: "", budget: "", hardware: "",
  name: "", mobile: "", email: "", websiteUrl: "", consent: false, fax: "",
};
const DRAFT = "tps-request-draft-v3";
const HARDWARE = ["iot", "robotics", "embedded"];
const STEPS = ["Your project", "Domain & technology", "Requirements", "Contact details", "Review"] as const;
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`);
const website = (v: string) => { try { const u = new URL(v); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") && !u.username; } catch { return false; } };

export default function CustomizeProjectForm({ base, initialTopic }: { base?: string; initialTopic?: string }) {
  const id = useId();
  const [f, setF] = useState<Fields>(() => ({ ...EMPTY, idea: initialTopic ?? "" }));
  const [step, setStep] = useState(0);
  const [customTech, setCustomTech] = useState("");
  const [images, setImages] = useState<PickedFile[]>([]);
  const [pdfs, setPdfs] = useState<PickedFile[]>([]);
  const [inspection, setInspection] = useState<RepoInspection | null>(null);
  const [baseTitle, setBaseTitle] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<{ message: string; unavailable: boolean } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const submissionKey = useRef(newKey());
  const started = useRef(Date.now());
  const startedTracked = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const ready = useRef(false);
  const firstRender = useRef(true);

  useEffect(() => {
    track("request_form_open");
    try {
      const raw = localStorage.getItem(DRAFT);
      if (raw && !initialTopic && !base) {
        const d = JSON.parse(raw) as Partial<Fields>;
        setF((x) => ({ ...x, ...d, consent: false, fax: "" }));
        if (d.idea || d.projectName) setDraftRestored(true);
      }
    } catch { /* unreadable draft: start fresh */ }
    ready.current = true;
    void api.get<{ known: boolean; prefill?: { name?: string; mobile?: string; email?: string } }>("/leads/me").then((r) => {
      if (!r.ok || !r.data.known || !r.data.prefill) return;
      const p = r.data.prefill;
      setF((x) => ({ ...x, name: x.name || p.name || "", mobile: x.mobile || p.mobile || "", email: x.email || p.email || "" }));
    });
  }, [base, initialTopic]);

  // "Customize this project" links pass ?base=slug: name it and preselect its domain.
  useEffect(() => {
    if (!base) return;
    void api.get<{ title: string; domain: string }>(`/catalogue/projects/${encodeURIComponent(base)}`).then((r) => {
      if (!r.ok) return;
      setBaseTitle(r.data.title);
      const d = r.data.domain;
      setF((x) => ({ ...x, domain: x.domain || (DOMAIN_OPTIONS.some((o) => o.v === d) ? d : d === "embedded" ? "iot" : ""), projectName: x.projectName || `${r.data.title} (customised)`.slice(0, 200),
        idea: x.idea || `Customise "${r.data.title}" for my college requirements: `, startingPoint: x.startingPoint || "existing" }));
    });
  }, [base]);

  useEffect(() => {
    if (!ready.current || saved) return;
    const t = setTimeout(() => { try { const { consent: _c, fax: _w, ...rest } = f; localStorage.setItem(DRAFT, JSON.stringify(rest)); } catch { /* storage blocked */ } }, 400);
    return () => clearTimeout(t);
  }, [f, saved]);

  // Move focus to the new step's heading so keyboard and screen-reader users land at the start of it.
  useEffect(() => { if (firstRender.current) { firstRender.current = false; return; } headingRef.current?.focus(); }, [step]);
  useEffect(() => { if (saved) doneRef.current?.focus(); }, [saved]);

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    if (!startedTracked.current && k !== "fax") { startedTracked.current = true; track("request_form_start"); }
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => { if (!e[k]) return e; const { [k]: _, ...rest } = e; return rest; });
  };
  const toggle = (k: "technologies" | "services", v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v].slice(0, 20));
  const techChoices = useMemo(() => [...new Set([...(f.domain ? techOptionsFor(f.domain) : []), ...f.technologies])], [f.domain, f.technologies]);
  const hardware = HARDWARE.includes(f.domain);
  const services = CUSTOM_DELIVERABLES.filter((d) => (d !== "Circuit diagram" && d !== "Hardware kit") || hardware);
  const domainLabel = DOMAIN_OPTIONS.find((d) => d.v === f.domain)?.label;
  const fileNames = [...images, ...pdfs].map((x) => x.file.name);
  const message = requestMessage({ kind: "customize", reference: saved?.referenceId, name: f.name, domain: domainLabel, projectType: f.category || undefined, projectName: f.projectName, idea: f.idea,
    technologies: f.technologies, githubUrl: f.githubUrl, requirements: f.requirements, files: fileNames, selected: baseTitle ?? undefined });

  function addCustomTech() {
    const t = customTech.trim().replace(/\s+/g, " ").slice(0, 60);
    if (t && !f.technologies.some((x) => x.toLowerCase() === t.toLowerCase())) set("technologies", [...f.technologies, t].slice(0, 20));
    setCustomTech("");
  }

  function check(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (f.projectName.trim().length < 3) e.projectName = "Give your project a short name (at least 3 characters).";
      if (f.idea.trim().length < 20) e.idea = "Describe your project in at least 20 characters.";
    }
    if (s === 1 && !f.domain) e.domain = "Choose the domain closest to your project.";
    if (s === 2) { const repoErr = githubRepoError(f.githubUrl); if (repoErr) e.githubUrl = repoErr; }
    if (s === 3) {
      if (!isValidName(f.name)) e.name = NAME_MESSAGE;
      if (f.mobile.replace(/\D/g, "").length < 10) e.mobile = "Enter your 10-digit WhatsApp number.";
      if (f.email.trim() && !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = "This email doesn't look right. Fix it or leave it empty.";
      if (f.websiteUrl.trim() && !website(f.websiteUrl.trim())) e.websiteUrl = "Enter a full address like https://example.com, or leave it empty.";
      if (!f.consent) e.consent = "Please tick the box so we can contact you about this request.";
    }
    return e;
  }
  const stepOf: Record<string, number> = { projectName: 0, idea: 0, category: 0, domain: 1, technologies: 1, githubUrl: 2, files: 2, requirements: 2, name: 3, mobile: 3, email: 3, websiteUrl: 3, consent: 3 };

  function focusFirst(e: Record<string, string>) {
    const k = Object.keys(e)[0];
    if (!k) return;
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${k}"] input, [data-field="${k}"] textarea, [data-field="${k}"] select, [data-field="${k}"] button`)?.focus());
  }
  function next() {
    const e = check(step); setErrors(e);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }
  function go(s: number) { setErrors({}); setStep(s); }

  async function submit() {
    if (sending) return;
    for (let s = 0; s < 4; s++) { const e = check(s); if (Object.keys(e).length) { setErrors(e); setStep(s); focusFirst(e); return; } }
    setSending(true); setFailure(null); setProgress(0);
    const advanced = Object.fromEntries(Object.entries({ deadline: f.deadline, budget: f.budget, hardware: hardware ? f.hardware : "" }).filter(([, v]) => v));
    const payload = {
      projectName: f.projectName.trim(), idea: f.idea.trim(), category: f.category || undefined, domain: f.domain, technologies: f.technologies,
      startingPoint: f.startingPoint || undefined, githubUrl: f.githubUrl.trim() || undefined, services: f.services.filter((x) => services.includes(x)), requirements: f.requirements.trim() || undefined,
      advanced, name: f.name.trim(), mobile: f.mobile.trim(), email: f.email.trim() || undefined, websiteUrl: f.websiteUrl.trim() || undefined, consent: f.consent, fax: f.fax,
      baseProject: base, submissionKey: submissionKey.current, elapsedMs: Date.now() - started.current,
    };
    const form = new FormData();
    form.append("payload", new Blob([JSON.stringify(payload)], { type: "application/json" }), "payload.json");
    for (const x of [...images, ...pdfs]) form.append("files", x.file, x.file.name);
    const r = await uploadForm<Saved>("/requests/custom", form, { onProgress: setProgress, timeoutMs: 180_000 });
    setSending(false);
    if (r.ok) {
      setSaved(r.data);
      track("custom_request_submit", f.domain);
      try { localStorage.removeItem(DRAFT); } catch { /* ignore */ }
      return;
    }
    const fe = (r.body as { fieldErrors?: Record<string, string> } | undefined)?.fieldErrors;
    if (fe && Object.keys(fe).length) {
      const firstStep = Math.min(...Object.keys(fe).map((k) => stepOf[k] ?? 3));
      setErrors(fe); setStep(firstStep); focusFirst(fe);
      setFailure({ message: "Please correct the highlighted fields. Nothing was saved yet.", unavailable: false });
      return;
    }
    const unavailable = isUnavailable(r);
    setFailure({
      unavailable,
      message: r.status === 429 ? "Too many requests from this network. Nothing was saved; please wait a little, or send your details on WhatsApp."
        : r.status === 413 ? "The attached files are too large together. Remove one and try again."
        : unavailable ? "We couldn't reach our server, so your request was not saved. Everything you typed is still here."
        : `${r.error} Nothing was saved.`,
    });
  }

  if (saved) {
    return (
      <div className="mx-auto max-w-4xl" role="status">
        <div className="glass-light enter p-6 text-center sm:p-10">
          <CircleCheck size={52} className="mx-auto text-moss" aria-hidden />
          <h2 ref={doneRef} tabIndex={-1} className="t-h2 mt-4 outline-none">Your request is saved.</h2>
          <p className="t-lead mx-auto mt-3">Your reference number is <strong className="font-mono">{saved.referenceId}</strong>. Keep it handy: a mentor will reply on WhatsApp, usually within a few hours.</p>
          {!!saved.files?.length && <p className="mt-3 text-sm text-ink-2">{saved.files.length} file{saved.files.length === 1 ? "" : "s"} stored privately with your request: {saved.files.map((x) => x.name).join(", ")}.</p>}
          {saved.repository && <p className="mt-2 text-sm text-ink-2">Repository: {saved.repository.message}</p>}
        </div>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {["We read your request and files", "A mentor messages you on WhatsApp to confirm scope and price", "Work starts once you agree. Nothing is charged online"].map((t, i) => (
            <li key={t} className="rounded-2xl border border-line bg-card p-4 text-sm"><span className="t-meta text-muted">Step {i + 1}</span><p className="mt-1">{t}</p></li>
          ))}
        </ol>
        {saved.summary && (
          <section aria-labelledby={`${id}-sum`} className="mt-6 rounded-3xl border border-line bg-card p-6 sm:p-8">
            <h3 id={`${id}-sum`} className="t-h3">Your requirement summary</h3>
            <p className="mt-1 text-sm text-ink-2">Built from what you entered{saved.repository?.status === "PUBLIC_RETRIEVED" ? " and what we could read from your public repository" : ""}. The team reviews it before replying.</p>
            <dl className="mt-5 grid gap-5 md:grid-cols-2">
              {SUMMARY_SECTIONS.filter(([k]) => saved.summary?.[k]?.length).map(([k, label], i) => (
                <div key={k} className="min-w-0">
                  <dt className="t-meta text-muted">{i + 1}. {label}</dt>
                  <dd className="mt-1.5"><ul className="list-disc space-y-1 pl-5 text-sm text-ink-2 [overflow-wrap:anywhere]">{saved.summary![k].map((line) => <li key={line}>{line}</li>)}</ul></dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <div className="mt-6"><WhatsAppFallback saved message={message} fileNames={fileNames} /></div>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/projects" className="btn btn-ghost">Explore projects</Link><Link href="/finder" className="btn btn-ghost">Unlock Projects</Link></div>
      </div>
    );
  }

  const optional = <span className="font-normal text-muted"> (optional)</span>;
  const err = (k: string) => (errors[k] ? <p id={`${id}-${k}-err`} role="alert" className="err">{errors[k]}</p> : null);
  const described = (k: string) => (errors[k] ? `${id}-${k}-err` : undefined);
  const choice = (selected: boolean) => `flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-2.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet ${selected ? "border-violet bg-violet-soft" : "border-line-strong hover:border-ink"}`;
  const isReview = step === 4;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (isReview) void submit(); else next(); }} noValidate className="mx-auto max-w-3xl">
      {/* Progress tracker */}
      <ol className="mb-6 grid grid-cols-5 gap-1.5" aria-label="Form progress">
        {STEPS.map((label, i) => (
          <li key={label} className="min-w-0">
            <button type="button" disabled={i > step} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className="group block w-full text-left disabled:cursor-default">
              <span className={`block h-1.5 rounded-full transition-colors duration-300 ${i < step ? "bg-moss" : i === step ? "bg-violet" : "bg-line"}`} />
              <span className={`mt-2 hidden text-xs sm:block ${i === step ? "font-semibold text-ink" : "text-muted"}`}>{i < step ? <Check size={12} className="mr-1 inline" aria-hidden /> : null}{label}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="t-meta text-muted" aria-live="polite">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>

      {baseTitle && step === 0 && <p className="mt-3 rounded-2xl border border-violet/25 bg-violet-soft px-4 py-3 text-sm">Starting from <strong>{baseTitle}</strong>. Describe what you want changed.</p>}
      {draftRestored && step === 0 && <p className="mt-3 rounded-2xl border border-line bg-paper px-4 py-3 text-sm text-ink-2">We restored what you typed earlier on this device. Files are not kept between visits; attach them again.{" "}
        <button type="button" className="link" onClick={() => { setF(EMPTY); setDraftRestored(false); try { localStorage.removeItem(DRAFT); } catch { /* ignore */ } }}>Start again</button></p>}

      <section key={step} className="enter mt-4 rounded-3xl border border-line bg-card p-5 sm:p-8" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} ref={headingRef} tabIndex={-1} className="t-h3 outline-none">{["Tell us about your project", "Which area is it in?", "What do you need?", "How can we reach you?", "Check everything before sending"][step]}</h2>

        {step === 0 && (
          <div className="mt-5 grid gap-5">
            <div data-field="projectName">
              <label htmlFor={`${id}-pn`} className="label">Project name</label>
              <input id={`${id}-pn`} className="field" maxLength={200} value={f.projectName} placeholder="e.g. Smart parking with live slot display" aria-invalid={errors.projectName ? true : undefined} aria-describedby={described("projectName")} onChange={(e) => set("projectName", e.target.value)} />
              <p className="mt-1 text-xs text-muted">A working title is fine. You can change it later.</p>
              {err("projectName")}
            </div>
            <div data-field="idea">
              <label htmlFor={`${id}-idea`} className="label">Describe what you want to build</label>
              <textarea id={`${id}-idea`} rows={5} maxLength={4000} className="field" value={f.idea} aria-invalid={errors.idea ? true : undefined} aria-describedby={described("idea") ?? `${id}-idea-count`}
                placeholder="e.g. A parking system that shows free slots on a phone and sends an SMS when the parking is full." onChange={(e) => set("idea", e.target.value)} />
              <p id={`${id}-idea-count`} className="mt-1 text-right text-xs text-muted">{f.idea.trim().length < 20 ? `${20 - f.idea.trim().length} more characters needed` : `${f.idea.length} / 4000`}</p>
              {err("idea")}
            </div>
            <div data-field="category">
              <label htmlFor={`${id}-cat`} className="label">What kind of project is it?{optional}</label>
              <select id={`${id}-cat`} className="field" value={f.category} onChange={(e) => set("category", e.target.value)}><option value="">Choose…</option>{REQUEST_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="mt-5 grid gap-6">
            <fieldset data-field="domain" aria-describedby={described("domain")}>
              <legend className="label">Project domain</legend>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {DOMAIN_OPTIONS.map((o) => (
                  <label key={o.v} className={choice(f.domain === o.v)}>
                    <input type="radio" name={`${id}-domain`} value={o.v} checked={f.domain === o.v} onChange={() => set("domain", o.v)} className="sr-only" />
                    <span aria-hidden className={`h-4 w-4 shrink-0 rounded-full border-2 ${f.domain === o.v ? "border-violet bg-violet" : "border-line-strong"}`} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{o.label}</span>
                  </label>
                ))}
              </div>
              {err("domain")}
            </fieldset>
            <div>
              <p className="label">Technologies you prefer{optional}</p>
              <p className="mb-3 text-sm text-ink-2">{f.domain ? "Suggestions for this domain. Pick any, or add your own." : "Choose a domain above to see suggestions."}</p>
              {techChoices.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Technologies">{techChoices.map((t) => <button key={t} type="button" className="chip" aria-pressed={f.technologies.includes(t)} onClick={() => toggle("technologies", t)}>{t}</button>)}</div>}
              <div className="mt-3 flex gap-2">
                <label htmlFor={`${id}-tech`} className="sr-only">Add another technology</label>
                <input id={`${id}-tech`} className="field" placeholder="Add another, e.g. Flutter, MQTT, YOLOv8" maxLength={60} value={customTech}
                  onChange={(e) => setCustomTech(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomTech(); } }} />
                <button type="button" className="btn btn-ghost shrink-0" onClick={addCustomTech} disabled={!customTech.trim()}><Plus size={17} aria-hidden /> Add</button>
              </div>
              {f.technologies.length > 0 && <p className="mt-3 text-sm text-ink-2">Selected: {f.technologies.map((t) => (
                <span key={t} className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-violet-soft px-2.5 py-0.5 text-violet-ink">{t}<button type="button" onClick={() => toggle("technologies", t)} aria-label={`Remove ${t}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/70"><X size={12} aria-hidden /></button></span>
              ))}</p>}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 grid gap-6">
            <p className="text-sm text-ink-2">Everything on this step is optional. The more you tell us, the more accurate our reply.</p>
            <fieldset>
              <legend className="label">Where are you starting from?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([["scratch", "Starting from scratch"], ["existing", "I have a project to improve"]] as const).map(([v, label]) => (
                  <label key={v} className={choice(f.startingPoint === v)}>
                    <input type="radio" name={`${id}-start`} value={v} checked={f.startingPoint === v} onChange={() => set("startingPoint", v)} className="sr-only" />
                    <span aria-hidden className={`h-4 w-4 shrink-0 rounded-full border-2 ${f.startingPoint === v ? "border-violet bg-violet" : "border-line-strong"}`} />{label}
                  </label>
                ))}
              </div>
            </fieldset>
            {f.startingPoint !== "scratch" && <div data-field="githubUrl"><GitHubRepoField value={f.githubUrl} onChange={(v) => set("githubUrl", v)} error={errors.githubUrl} inspection={inspection} onInspection={setInspection} /></div>}
            <fieldset>
              <legend className="label">Services you need</legend>
              <div className="flex flex-wrap gap-2">{services.map((d) => <button key={d} type="button" className="chip" aria-pressed={f.services.includes(d)} onClick={() => toggle("services", d)}>{d}</button>)}</div>
            </fieldset>
            <div>
              <label htmlFor={`${id}-req`} className="label">Additional requirements</label>
              <textarea id={`${id}-req`} rows={4} maxLength={4000} className="field" value={f.requirements} onChange={(e) => set("requirements", e.target.value)}
                placeholder={"One per line, e.g.\nAdd an admin login\nSend alerts on WhatsApp instead of SMS"} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label htmlFor={`${id}-deadline`} className="label">When do you need it?</label><select id={`${id}-deadline`} className="field" value={f.deadline} onChange={(e) => set("deadline", e.target.value)}><option value="">Not decided</option>{TIMEFRAMES.map((o) => <option key={o}>{o}</option>)}</select></div>
              <div><label htmlFor={`${id}-budget`} className="label">Budget</label><select id={`${id}-budget`} className="field" value={f.budget} onChange={(e) => set("budget", e.target.value)}><option value="">Prefer to discuss</option>{BUDGETS.map((o) => <option key={o}>{o}</option>)}</select></div>
              {hardware && <div className="sm:col-span-2"><label htmlFor={`${id}-hardware`} className="label">Hardware components</label><select id={`${id}-hardware`} className="field" value={f.hardware} onChange={(e) => set("hardware", e.target.value)}><option value="">Not sure yet</option>{HARDWARE_STATUS.map((o) => <option key={o}>{o}</option>)}</select></div>}
            </div>
            <div data-field="files">
              <p className="label">Reference images and documents</p>
              <div className="grid gap-5 md:grid-cols-2">
                <FileDropzone kind="image" label="Images" hint="Screenshots, sketches, circuit photos. JPG, PNG or WebP." files={images} total={images.length + pdfs.length} onChange={setImages} disabled={sending} />
                <FileDropzone kind="pdf" label="Documents" hint="Synopsis, guide's format, problem statement. PDF only." files={pdfs} total={images.length + pdfs.length} onChange={setPdfs} disabled={sending} />
              </div>
              {err("files")}
              <p className="mt-3 flex items-start gap-2 text-xs text-muted"><ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden />Files are stored privately with your request and seen only by our team. Up to {MAX_FILES} files.</p>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {([["name", "Full name", "name", "text", false], ["mobile", "WhatsApp number", "tel", "tel", false], ["email", "Email", "email", "email", true], ["websiteUrl", "Website or portfolio", "url", "url", true]] as const).map(([k, label, ac, type, opt]) => (
                <div key={k} className="min-w-0" data-field={k}>
                  <label htmlFor={`${id}-${k}`} className="label">{label}{opt && optional}</label>
                  <input id={`${id}-${k}`} className="field" type={type} autoComplete={ac} inputMode={k === "mobile" ? "tel" : undefined} value={f[k]} placeholder={k === "websiteUrl" ? "https://" : undefined}
                    aria-invalid={errors[k] ? true : undefined} aria-describedby={described(k)} onChange={(e) => set(k, e.target.value)} />
                  {err(k)}
                </div>
              ))}
            </div>
            <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>Fax<input tabIndex={-1} autoComplete="off" value={f.fax} onChange={(e) => set("fax", e.target.value)} /></label></div>
            <label className="mt-5 flex items-start gap-3 text-sm text-ink-2" data-field="consent">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-violet)]" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} aria-invalid={errors.consent ? true : undefined} aria-describedby={described("consent")} />
              <span>I agree that The Project Solution may contact me on WhatsApp or phone about this request and keep my files for it. See the <Link href="/privacy-policy" className="link" target="_blank">privacy policy</Link>.</span>
            </label>
            {err("consent")}
          </div>
        )}

        {isReview && (
          <div className="mt-5 grid gap-4">
            {([
              [0, "Your project", [["Project name", f.projectName], ["Description", f.idea], ["Kind of project", f.category]]],
              [1, "Domain & technology", [["Domain", domainLabel], ["Technologies", f.technologies.join(", ")]]],
              [2, "Requirements", [["Starting point", f.startingPoint === "scratch" ? "From scratch" : f.startingPoint === "existing" ? "Improving an existing project" : ""], ["GitHub", f.githubUrl], ["Services", f.services.filter((x) => services.includes(x)).join(", ")],
                ["Additional requirements", f.requirements], ["Deadline", f.deadline], ["Budget", f.budget], ["Hardware", hardware ? f.hardware : ""], ["Files", fileNames.join(", ")]]],
              [3, "Contact details", [["Name", f.name], ["WhatsApp", f.mobile], ["Email", f.email], ["Website", f.websiteUrl]]],
            ] as const).map(([s, title, rows]) => (
              <div key={title} className="rounded-2xl border border-line p-4">
                <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{title}</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => go(s)} aria-label={`Edit ${title.toLowerCase()}`}><Pencil size={14} aria-hidden /> Edit</button></div>
                <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[10rem_1fr]">
                  {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{v}</dd></div>)}
                </dl>
              </div>
            ))}
          </div>
        )}
      </section>

      {failure && (
        <div className="mt-5 grid gap-4">
          <p role="alert" className="rounded-2xl border border-[#b3261e]/30 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#8c1d16]">{failure.message}</p>
          {!Object.keys(errors).length && <WhatsAppFallback saved={false} message={message} fileNames={fileNames} onRetry={() => void submit()} retrying={sending} />}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)} disabled={sending}><ArrowLeft size={17} aria-hidden /> Back</button> : <span className="text-sm text-muted">About 2 minutes · nothing is charged online</span>}
        {isReview
          ? <button type="submit" className="btn btn-primary btn-lg" disabled={sending}><Send size={18} aria-hidden /> {sending ? (images.length + pdfs.length ? `Uploading… ${Math.round(progress * 100)}%` : "Sending…") : "Submit Request"}</button>
          : <button type="submit" className="btn btn-primary btn-lg">{step === 3 ? "Review my request" : "Continue"} <ArrowRight size={18} aria-hidden /></button>}
      </div>
      {sending && images.length + pdfs.length > 0 && (
        <div role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-2">
          <div className="h-full bg-violet transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
    </form>
  );
}
