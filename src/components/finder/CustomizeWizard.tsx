"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, GitCompare, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import ProjectVisual from "@/components/projects/ProjectVisual";
import WhatsAppFallback from "@/components/whatsapp/WhatsAppFallback";
import { useCatalogueAccess, useCatalogueItems } from "@/components/access/CatalogueAccess";
import { api, isUnavailable } from "@/lib/api/client";
import { track } from "@/lib/analytics";
import { themeName, trackOf, type DiscoveryItem, type Visual } from "@/lib/catalogue";
import { useList } from "@/lib/local-lists";
import { NAME_MESSAGE, isValidName } from "@/lib/lead-rules";
import { requestMessage } from "@/lib/whatsapp";
import {
  APPROACHES, BRANCHES, BUDGET_RANGES, COMPLEXITY, COURSES, DEADLINES, DELIVERABLES, DOMAIN_OPTIONS, EMPTY_ANSWERS, HARDWARE_AVAILABILITY,
  HARDWARE_DELIVERABLES, HARDWARE_DOMAINS, OPEN_PROJECT_TYPES, TEAMS, YEARS, recommendLocally, techOptionsFor, type Recommendation, type WizardAnswers,
} from "@/lib/finder";

/**
 * Unlock Projects: a 7-step guided enquiry.
 * Steps 1–5 collect requirements (step 2's project types come from the real catalogue: GET /catalogue/project-types),
 * step 6 recommends real catalogue records (API, else the same rules offline), step 7 saves the enquiry
 * (POST /leads/custom → leads + project_interests) and confirms with a reference.
 * While the catalogue is locked the matches are counted and described but not named; saving the enquiry unlocks the
 * catalogue, and the confirmation then names them. Answers are kept for this browser tab (sessionStorage), so a reload
 * or a failed save loses nothing; if saving fails the same details can be sent on WhatsApp.
 */
const STEPS = ["Domain", "Project type", "Academic details", "Technology", "Requirements", "Recommendations", "Your details"] as const;
const DRAFT = "tps-unlock-draft-v1";
type Contact = { name: string; mobile: string; email: string; college: string; consent: boolean; website: string };
type Rec = Recommendation | (Omit<DiscoveryItem, "order"> & { score: number; reasons: string[]; order?: number });
/** A match returned while the catalogue is locked: no slug or title. */
type BlindRec = { kind: "detailed" | "topic"; domain: string; themes: string[]; technologies?: string[]; visual: Visual; score: number; reasons: string[] };
type ProjectType = { key: string; label: string; count?: number; hint?: string };
type Types = { domain: string; status: "loading" | "ok" | "error"; items: ProjectType[] };

function Option({ name, value, label, hint, checked, onChange, multi, badge }: { name: string; value: string; label: string; hint?: string; checked: boolean; onChange: () => void; multi?: boolean; badge?: string }): React.ReactElement {
  return (
    <label className={`relative flex min-h-14 min-w-0 cursor-pointer items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet ${checked ? "border-violet bg-violet-soft" : "border-line-strong bg-card hover:border-ink"}`}>
      <input type={multi ? "checkbox" : "radio"} name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center border-2 ${multi ? "rounded-md" : "rounded-full"} ${checked ? "border-violet bg-violet" : "border-line-strong"}`}>{checked && <Check size={12} className="text-white" strokeWidth={3} />}</span>
      <span className="min-w-0"><span className="block font-semibold [overflow-wrap:anywhere]">{label}{badge && <span className="t-meta ml-2 rounded-full bg-ember-soft px-2 py-0.5 text-ember-ink">{badge}</span>}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
    </label>
  );
}

const isOpenType = (k: string) => OPEN_PROJECT_TYPES.some((o) => o.key === k);

export default function CustomizeWizard({ initialDomain, base }: { initialDomain?: string; base?: string }) {
  const access = useCatalogueAccess();
  const items = useCatalogueItems().items ?? [];
  const compare = useList("compare");
  const baseItem = base ? items.find((p) => p.slug === base) : undefined;
  const startDomain = baseItem ? (baseItem.domain === "embedded" ? "iot" : baseItem.domain) : DOMAIN_OPTIONS.some((d) => d.v === initialDomain) ? initialDomain! : "";
  const [a, setA] = useState<WizardAnswers>({ ...EMPTY_ANSWERS, domain: startDomain, approach: baseItem ? "modify" : "" });
  const [step, setStep] = useState(startDomain ? 1 : 0);
  const [types, setTypes] = useState<Types | null>(null);
  const [customTech, setCustomTech] = useState("");
  const [recs, setRecs] = useState<{ list: Rec[]; offline: boolean; blind?: BlindRec[] } | null>(null);
  const [chosen, setChosen] = useState<string>(baseItem?.slug ?? "");
  const [contact, setContact] = useState<Contact>({ name: "", mobile: "", email: "", college: "", consent: false, website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; fallback: boolean } | null>(null);
  const [compareNote, setCompareNote] = useState("");
  const [done, setDone] = useState<{ ref: string; slug?: string } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const restored = useRef(false);
  const started = useRef(Date.now());
  const reduce = useReducedMotion();
  const id = useId();

  useEffect(() => {
    // Restore this tab's answers after hydration. A domain chosen through the page link (?domain=) or a ?base= project
    // wins over an older draft for a different domain, so the preselection is never silently replaced.
    try {
      const raw = sessionStorage.getItem(DRAFT);
      if (raw) {
        const d = JSON.parse(raw) as { a?: Partial<WizardAnswers>; step?: number; chosen?: string };
        if (d.a && (!startDomain || d.a.domain === startDomain)) {
          setA((x) => ({ ...x, ...d.a, technologies: d.a?.technologies ?? [], deliverables: d.a?.deliverables ?? [] }));
          if (typeof d.step === "number") setStep(Math.max(0, Math.min(4, d.step))); // recommendations are recomputed, never restored
          if (d.chosen) setChosen(d.chosen);
        }
      }
    } catch { /* unreadable draft: start fresh */ }
    restored.current = true;
    void api.get<{ known: boolean; prefill?: Partial<Contact> & { course?: string; academicYear?: string } }>("/leads/me").then((r) => {
      if (!r.ok || !r.data.known || !r.data.prefill) return;
      const p = r.data.prefill;
      setContact((c) => ({ ...c, name: p.name ?? "", mobile: p.mobile ?? "", email: p.email ?? "", college: p.college ?? "" }));
      setA((x) => ({ ...x, course: x.course || p.course || "", year: x.year || p.academicYear || "" }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, after hydration
  }, []);
  useEffect(() => {
    if (!restored.current || done) return;
    try { sessionStorage.setItem(DRAFT, JSON.stringify({ a, step, chosen })); } catch { /* storage blocked */ }
  }, [a, step, chosen, done]);
  useEffect(() => { if (!mounted.current) { mounted.current = true; return; } headRef.current?.focus(); }, [step, done]);
  // "Customize this project" links pass ?base=; the readable record arrives after the first render.
  const baseApplied = useRef(!!baseItem);
  useEffect(() => {
    if (!baseItem || baseApplied.current) return;
    baseApplied.current = true;
    setA((x) => (x.domain ? x : { ...x, domain: baseItem.domain === "embedded" ? "iot" : baseItem.domain, approach: x.approach || "modify" }));
    setChosen((c) => c || baseItem.slug);
    setStep((st) => (st === 0 ? 1 : st));
  }, [baseItem]);

  // Step 2 options: the project types that really exist in the catalogue for this domain.
  async function loadTypes(domain: string) {
    if (!domain || domain === "other") { setTypes({ domain, status: "ok", items: [] }); return; }
    setTypes({ domain, status: "loading", items: [] });
    const r = await api.get<{ items: ProjectType[] }>(`/catalogue/project-types?domain=${encodeURIComponent(domain)}`, { timeoutMs: 15_000 });
    setTypes((t) => (t && t.domain !== domain ? t : r.ok ? { domain, status: "ok", items: r.data.items ?? [] } : { domain, status: "error", items: [] }));
  }
  useEffect(() => { if (a.domain && types?.domain !== a.domain) void loadTypes(a.domain); }, [a.domain]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof WizardAnswers>(k: K, v: WizardAnswers[K]) => setA((x) => ({ ...x, [k]: v }));
  const toggle = (k: "technologies" | "deliverables", v: string) => setA((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v].slice(0, 20) }));
  const chooseDomain = (d: string) => setA((x) => (x.domain === d ? x : { ...x, domain: d, projectType: "", technologies: [], hardware: "", deliverables: x.deliverables.filter((v) => HARDWARE_DOMAINS.includes(d) || !HARDWARE_DELIVERABLES.includes(v)) }));
  const hardware = HARDWARE_DOMAINS.includes(a.domain);
  const techChoices = useMemo(() => [...new Set([...techOptionsFor(a.domain), ...a.technologies])], [a.domain, a.technologies]);
  const typeLabel = [...(types?.items ?? []), ...OPEN_PROJECT_TYPES].find((t) => t.key === a.projectType)?.label ?? "";
  const domainLabel = DOMAIN_OPTIONS.find((d) => d.v === a.domain)?.label ?? "";
  const requirementsText = [a.functionality, a.collegeRequirements, a.additional].filter(Boolean).join(". ");
  const chosenTitle = recs?.list.find((r) => r.slug === chosen)?.title ?? (chosen && baseItem?.slug === chosen ? baseItem.title : undefined);

  const canNext = [!!a.domain, !!a.projectType, !!a.course, true, true, true, true][step];

  function addCustomTech() {
    const t = customTech.trim().replace(/\s+/g, " ").slice(0, 60);
    if (t && !a.technologies.some((x) => x.toLowerCase() === t.toLowerCase())) set("technologies", [...a.technologies, t].slice(0, 20));
    setCustomTech("");
  }

  async function loadRecommendations() {
    setRecs(null);
    const domain = a.domain === "other" ? "" : a.domain;
    const projectType = isOpenType(a.projectType) ? undefined : a.projectType;
    const res = await api.post<{ items: Rec[]; locked?: boolean }>("/catalogue/recommend", { domain, projectType, technologies: a.technologies, requirements: requirementsText, branch: a.branch });
    if (res.ok && res.data.locked) setRecs({ list: [], blind: res.data.items as unknown as BlindRec[], offline: false });
    else if (res.ok && Array.isArray(res.data.items)) setRecs({ list: res.data.items.map((r) => ({ ...r, track: trackOf(r.domain).key })), offline: false });
    else setRecs({ list: items.length ? recommendLocally(items, domain, a.technologies, requirementsText, a.branch) : [], offline: true });
    track("finder_complete", a.domain || "any");
  }

  function next() {
    if (step === 4) void loadRecommendations();
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (sending) return; // no duplicate submissions while one is in flight
    const err: Record<string, string> = {};
    if (!isValidName(contact.name)) err.name = NAME_MESSAGE;
    if (contact.mobile.replace(/\D/g, "").length < 10) err.mobile = "Enter your 10-digit mobile/WhatsApp number.";
    if (contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email)) err.email = "Enter a valid email or leave it empty.";
    if (!contact.consent) err.consent = "Please agree so we can contact you.";
    setErrors(err);
    if (Object.keys(err).length) return;
    setSending(true); setFailure(null);
    const answers = {
      domain: a.domain, projectType: a.projectType, projectTypeLabel: typeLabel || undefined, approach: a.approach || undefined, branch: a.branch, year: a.year, team: a.team,
      deadline: a.deadline || undefined, technologies: a.technologies, complexity: a.complexity, budget: a.budget || undefined, hardware: hardware ? a.hardware || undefined : undefined,
      deliverables: a.deliverables, functionality: a.functionality, collegeRequirements: a.collegeRequirements, additional: a.additional,
      requirements: requirementsText, selected: chosen || "custom idea",
    };
    const res = await api.post<{ referenceId: string; slug?: string }>("/leads/custom", {
      name: contact.name, mobile: contact.mobile, email: contact.email || undefined, college: contact.college || undefined,
      course: a.course, academicYear: a.year || undefined, consent: contact.consent, website: contact.website,
      elapsedMs: Date.now() - started.current, projectSlug: chosen || undefined, answers,
    });
    setSending(false);
    if (res.ok) {
      track("custom_request_submit", a.domain);
      setDone({ ref: res.data.referenceId, slug: res.data.slug });
      try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ }
      // Saved: the catalogue is now unlocked for this browser, so the matches can be named.
      if (await access.refresh() && recs?.blind) void loadRecommendations();
      return;
    }
    const fe = (res.body as { fieldErrors?: Record<string, string> } | undefined)?.fieldErrors;
    if (fe) { setErrors(fe); setFailure({ message: "Please correct the highlighted fields. Nothing was saved yet.", fallback: false }); return; }
    setFailure({
      fallback: true,
      message: res.status === 429 ? "Too many requests from this network, so nothing was saved. Try again later, or send your details on WhatsApp."
        : isUnavailable(res) ? "We couldn't reach our server, so your requirements were not saved. Your answers are kept on this page."
        : `${res.error} Nothing was saved.`,
    });
  }

  const message = requestMessage({
    kind: "unlock", reference: done?.ref, name: contact.name, course: [a.course, a.branch, a.year].filter(Boolean).join(", "), domain: domainLabel,
    projectType: typeLabel, selected: chosenTitle, technologies: a.technologies, requirements: requirementsText,
  });

  if (done) {
    return (
      <div className="mx-auto max-w-3xl" role="status">
        <div className="text-center">
          <CircleCheck size={52} className="mx-auto text-moss" aria-hidden />
          <h2 ref={headRef} tabIndex={-1} className="t-h2 mt-5 outline-none">Your requirements are saved.</h2>
          <p className="t-lead mx-auto mt-4">Reference <strong className="font-mono">{done.ref}</strong>. A project mentor will contact you on WhatsApp, usually within a few hours.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {done.slug && <Link href={`/projects/${done.slug}#details`} className="btn btn-ghost">View the project details</Link>}
            <Link href="/projects" className="btn btn-ghost">Keep exploring</Link>
          </div>
        </div>
        <div className="mt-8 text-left"><WhatsAppFallback saved message={message} /></div>
        {!!recs?.list.length && (
          <div className="mt-10 text-left">
            <h3 className="t-h3 text-center">Your closest catalogue matches</h3>
            <p className="mt-2 text-center text-sm text-ink-2">The catalogue is now unlocked on this device.</p>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {recs.list.slice(0, 6).map((r) => (
                <li key={r.slug} className="min-w-0"><Link href={`/projects/${r.slug}`} className="flex h-full flex-col rounded-2xl border border-line bg-card p-4 transition-colors hover:border-ink">
                  <span className="t-meta text-muted">{trackOf(r.domain).short}{r.kind === "topic" ? " · Project idea" : " · Full project"}</span>
                  <span className="mt-1 font-semibold leading-snug [overflow-wrap:anywhere]">{r.title}</span>
                  <span className="mt-2 text-sm text-ink-2">{r.reasons[0]}</span>
                </Link></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const optional = <span className="font-normal text-muted"> (optional)</span>;
  const Select = ({ k, label, options, opt }: { k: "course" | "branch" | "year" | "team" | "deadline" | "budget" | "hardware"; label: string; options: { v: string; label: string }[] | string[]; opt?: boolean }) => (
    <div className="min-w-0">
      <label htmlFor={`${id}-${k}`} className="label">{label}{opt && optional}</label>
      <select id={`${id}-${k}`} className="field" value={a[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">Select</option>
        {options.map((o) => typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
    </div>
  );
  const Area = ({ k, label, placeholder }: { k: "functionality" | "collegeRequirements" | "additional"; label: string; placeholder: string }) => (
    <div className="min-w-0">
      <label htmlFor={`${id}-${k}`} className="label">{label}{optional}</label>
      <textarea id={`${id}-${k}`} className="field" rows={3} maxLength={700} placeholder={placeholder} value={a[k]} onChange={(e) => set(k, e.target.value)} />
    </div>
  );

  const typeOptions = types?.domain === a.domain ? types : null;
  const body = [
    <div key="0" className="grid gap-3 sm:grid-cols-2">{DOMAIN_OPTIONS.map((o) => <Option key={o.v} name="domain" value={o.v} label={o.label} hint={o.hint} badge={o.recommended ? "Recommended" : undefined} checked={a.domain === o.v} onChange={() => chooseDomain(o.v)} />)}</div>,
    <div key="1" className="grid gap-6">
      <fieldset className="min-w-0">
        <legend className="label">Project types in {domainLabel || "this domain"}, from our catalogue</legend>
        {!typeOptions || typeOptions.status === "loading" ? (
          <div className="grid gap-3 sm:grid-cols-2" aria-busy="true" aria-label="Loading project types">{[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-paper-2" />)}</div>
        ) : (
          <>
            {typeOptions.status === "error" && (
              <p role="alert" className="mb-3 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink-2">We couldn&rsquo;t load the project types right now. Choose an option below, or{" "}
                <button type="button" className="link" onClick={() => void loadTypes(a.domain)}>try again</button>.</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {typeOptions.items.map((o) => <Option key={o.key} name="ptype" value={o.key} label={o.label} hint={`${o.count} ${o.count === 1 ? "project" : "projects"} in the catalogue`} checked={a.projectType === o.key} onChange={() => set("projectType", o.key)} />)}
              {OPEN_PROJECT_TYPES.map((o) => <Option key={o.key} name="ptype" value={o.key} label={o.label} hint={o.hint} checked={a.projectType === o.key} onChange={() => set("projectType", o.key)} />)}
            </div>
          </>
        )}
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="label">How do you want to start?{optional}</legend>
        <div className="grid gap-3 sm:grid-cols-2">{APPROACHES.map((o) => <Option key={o.v} name="approach" value={o.v} label={o.label} hint={o.hint} checked={a.approach === o.v} onChange={() => set("approach", a.approach === o.v ? "" : o.v)} />)}</div>
      </fieldset>
    </div>,
    <div key="2" className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {Select({ k: "course", label: "Course or degree", options: COURSES })}
        {Select({ k: "branch", label: "Branch or department", options: BRANCHES, opt: true })}
        {Select({ k: "year", label: "Academic year / semester", options: YEARS, opt: true })}
        {Select({ k: "team", label: "Individual or group", options: TEAMS, opt: true })}
        {Select({ k: "deadline", label: "Submission deadline", options: DEADLINES, opt: true })}
      </div>
      {Area({ k: "collegeRequirements", label: "College guidelines", placeholder: "Guide's rules, report format, must-use technology…" })}
    </div>,
    <div key="3">
      <p className="t-meta mb-3 text-muted">{hardware ? "Boards, modules and connectivity" : "Languages, frameworks and tools"} — pick any, add your own, or skip</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{techChoices.map((t) => <Option key={t} name="tech" value={t} label={t} multi checked={a.technologies.includes(t)} onChange={() => toggle("technologies", t)} />)}</div>
      <div className="mt-4 flex max-w-xl gap-2">
        <label htmlFor={`${id}-tech`} className="sr-only">Add another technology</label>
        <input id={`${id}-tech`} className="field" placeholder="Another technology, e.g. Flutter, MQTT, YOLOv8" maxLength={60} value={customTech}
          onChange={(e) => setCustomTech(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomTech(); } }} />
        <button type="button" className="btn btn-ghost shrink-0" onClick={addCustomTech} disabled={!customTech.trim()}><Plus size={17} aria-hidden /> Add</button>
      </div>
    </div>,
    <div key="4" className="grid gap-4">
      {Area({ k: "functionality", label: "What should the project do?", placeholder: "e.g. monitor soil moisture and send SMS alerts to the farmer" })}
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="min-w-0"><legend className="label">Preferred difficulty{optional}</legend><div className="flex flex-wrap gap-2">{COMPLEXITY.map((c) => <button key={c.v} type="button" className="chip" aria-pressed={a.complexity === c.v} onClick={() => set("complexity", a.complexity === c.v ? "" : c.v)}>{c.label}</button>)}</div></fieldset>
        {Select({ k: "budget", label: "Budget", options: BUDGET_RANGES, opt: true })}
        {hardware && Select({ k: "hardware", label: "Hardware components", options: HARDWARE_AVAILABILITY, opt: true })}
      </div>
      <fieldset className="min-w-0"><legend className="label">Deliverables you need{optional}</legend><div className="flex flex-wrap gap-2">{DELIVERABLES.filter((d) => hardware || !HARDWARE_DELIVERABLES.includes(d)).map((d) => <button key={d} type="button" className="chip" aria-pressed={a.deliverables.includes(d)} onClick={() => toggle("deliverables", d)}>{d}</button>)}</div></fieldset>
      {Area({ k: "additional", label: "Anything else?", placeholder: "Additional customisation requests" })}
    </div>,
    <div key="5">
      {!recs ? <div className="grid gap-3 sm:grid-cols-3" aria-busy="true" aria-label="Finding matches">{[0, 1, 2].map((i) => <div key={i} className="sheet h-56 animate-pulse" />)}</div> : (
        <>
          {recs.offline && <p className="mb-4 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink-2">Our server is unreachable, so these matches were worked out in your browser from the same catalogue and rules (without the project-type bonus). <button type="button" className="link" onClick={() => void loadRecommendations()}>Try the server again</button></p>}
          {recs.blind ? (
            recs.blind.length === 0 ? <p className="text-ink-2">No catalogue project matches closely — that&rsquo;s fine. Submit it as a custom idea and we&rsquo;ll build it for you.</p> : (
              <div>
                <p className="mb-4 rounded-xl border border-violet/25 bg-violet-soft px-4 py-3 text-sm text-ink-2"><strong className="text-ink">{recs.blind.length} close {recs.blind.length === 1 ? "match" : "matches"} found.</strong> Their names appear after you send your details in the next step: saving your request unlocks the whole catalogue.</p>
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Matches, names hidden until you send your details">
                  {recs.blind.map((r, i) => (
                    <li key={i} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-card">
                      <span className="relative block aspect-[16/8] overflow-hidden" aria-hidden><span className="absolute inset-0 blur-[2px]"><ProjectVisual slug={`match-${i}`} domain={r.domain} visual={r.visual} /></span>{i === 0 && <span className="t-meta absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-white">Best match</span>}</span>
                      <span className="block p-4">
                        <span className="t-meta text-muted">{trackOf(r.domain).short}{r.kind === "topic" ? " · Project idea" : " · Full project"}{r.themes[0] ? ` · ${themeName(r.themes[0])}` : ""}</span>
                        <span className="locked-title mt-1 block select-none font-semibold" aria-hidden>Matching project name hidden</span>
                        {!!r.technologies?.length && <span className="mt-2 block text-sm text-ink-2"><span className="font-semibold">Stack:</span> {r.technologies.slice(0, 5).join(", ")}</span>}
                        <ul className="mt-3 space-y-1 text-sm text-ink-2">{r.reasons.map((x) => <li key={x} className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-violet" aria-hidden /><span className="min-w-0">{x}</span></li>)}</ul>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : recs.list.length === 0 ? <p className="text-ink-2">No catalogue project matches closely — that&rsquo;s fine. Submit it as a custom idea and we&rsquo;ll build it for you.</p> : (
            <>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {recs.list.map((r, i) => (
                  <li key={r.slug} className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border-[1.5px] bg-card transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet ${chosen === r.slug ? "border-violet" : "border-line hover:border-ink"}`}>
                    <label className="flex flex-1 cursor-pointer flex-col">
                      <input type="radio" name="rec" className="sr-only" checked={chosen === r.slug} onChange={() => setChosen(r.slug)} />
                      <span className="relative block aspect-[16/8] overflow-hidden"><ProjectVisual slug={r.slug} domain={r.domain} visual={r.visual} />{i === 0 && <span className="t-meta absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-white">Best match</span>}</span>
                      <span className="flex flex-1 flex-col p-4">
                        <span className="t-meta text-muted">{trackOf(r.domain).short}{r.kind === "topic" ? " · Project idea" : " · Full project"}{r.themes[0] ? ` · ${themeName(r.themes[0])}` : ""}</span>
                        <span className="mt-1 font-semibold leading-snug [overflow-wrap:anywhere]">{r.title}</span>
                        {r.abstract && <span className="mt-2 line-clamp-3 block text-sm text-ink-2">{r.abstract}</span>}
                        {!!r.technologies.length && <span className="mt-2 block text-sm text-ink-2"><span className="font-semibold">Stack:</span> {r.technologies.slice(0, 5).join(", ")}</span>}
                        <ul className="mt-3 space-y-1 text-sm text-ink-2">{r.reasons.map((x) => <li key={x} className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-violet" aria-hidden /><span className="min-w-0">{x}</span></li>)}</ul>
                        <span className={`mt-auto pt-4 text-sm font-semibold ${chosen === r.slug ? "text-violet-ink" : "text-muted"}`}>{chosen === r.slug ? "Selected" : "Select this project"}</span>
                      </span>
                    </label>
                    <div className="border-t border-line px-4 py-2">
                      <button type="button" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ink-2 hover:text-ink" aria-pressed={compare.has(r.slug)}
                        onClick={() => setCompareNote(compare.toggle(r.slug) ?? "")}>
                        <GitCompare size={16} aria-hidden /> {compare.has(r.slug) ? "In comparison" : "Compare"}<span className="sr-only"> {r.title}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <p aria-live="polite" className="mt-3 min-h-5 text-sm text-ink-2">
                {compareNote || (compare.items.length > 1 ? <>{compare.items.length} projects chosen for comparison. <Link href="/compare" className="link" target="_blank">Compare them side by side</Link> (opens in a new tab; your answers stay here).</> : "")}
              </p>
            </>
          )}
          <label className={`mt-4 flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3 ${chosen === "" ? "border-violet bg-violet-soft" : "border-line-strong bg-card hover:border-ink"}`}>
            <input type="radio" name="rec" className="sr-only" checked={chosen === ""} onChange={() => setChosen("")} />
            <Sparkles size={20} className="shrink-0 text-violet" aria-hidden />
            <span><span className="block font-semibold">None of these — build my own custom idea</span><span className="block text-sm text-muted">We&rsquo;ll scope it from your requirements.</span></span>
          </label>
          <details className="mt-6 rounded-2xl border border-line bg-card p-5 text-sm">
            <summary className="cursor-pointer font-semibold">How recommendations work</summary>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-ink-2">
              <li>+40 for your chosen domain (+22 if the project also belongs to it; +12 for related hardware domains).</li>
              <li>+25 when the project fits the project type you chose in step 2.</li>
              <li>+15 for each technology you selected that the project names.</li>
              <li>+10 for each requirement keyword found in the project (up to three).</li>
              <li>+8 when full project details are available; +5 for hardware projects if your branch is electronics or electrical.</li>
              <li>IoT priority never outranks a better match. Nothing is based on payment or popularity. Only real catalogue projects are shown.</li>
            </ul>
          </details>
        </>
      )}
    </div>,
    <form key="6" id={`${id}-contact`} onSubmit={submit} noValidate className="grid gap-4">
      <p className="text-ink-2">{chosen ? <>You selected <strong className="text-ink">{chosenTitle ?? "a catalogue project"}</strong>.</> : "You're requesting a custom project."} Where should we send the proposal?</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {([["name", "Full name", "name", "text"], ["mobile", "WhatsApp / mobile number", "tel", "tel"], ["email", "Email", "email", "email"], ["college", "College", "organization", "text"]] as const).map(([k, label, ac, type]) => (
          <div key={k} className="min-w-0">
            <label htmlFor={`${id}-c-${k}`} className="label">{label}{(k === "email" || k === "college") && optional}</label>
            <input id={`${id}-c-${k}`} className="field" type={type} autoComplete={ac} value={contact[k]} aria-invalid={errors[k] ? true : undefined} aria-describedby={errors[k] ? `${id}-c-${k}-err` : undefined}
              onChange={(e) => setContact((c) => ({ ...c, [k]: e.target.value }))} />
            {errors[k] && <p id={`${id}-c-${k}-err`} role="alert" className="err">{errors[k]}</p>}
          </div>
        ))}
      </div>
      {errors.course && <p role="alert" className="err">{errors.course} <button type="button" className="link" onClick={() => setStep(2)}>Edit academic details</button></p>}
      {errors.domain && <p role="alert" className="err">{errors.domain} <button type="button" className="link" onClick={() => setStep(0)}>Choose a domain</button></p>}
      {errors.projectSlug && <p role="alert" className="err">{errors.projectSlug} <button type="button" className="link" onClick={() => { setChosen(""); setStep(5); }}>Choose again</button></p>}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={contact.website} onChange={(e) => setContact((c) => ({ ...c, website: e.target.value }))} /></label></div>
      <label className="flex items-start gap-3 text-sm text-ink-2">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-violet)]" checked={contact.consent} onChange={(e) => setContact((c) => ({ ...c, consent: e.target.checked }))} aria-invalid={errors.consent ? true : undefined} />
        <span>I agree that The Project Solution may contact me on WhatsApp/phone about this request. See the <Link href="/privacy-policy" className="link" target="_blank">privacy policy</Link>.</span>
      </label>
      {errors.consent && <p role="alert" className="err">{errors.consent}</p>}
      {failure && <p role="alert" className="rounded-xl border border-[#b3261e]/30 bg-[#b3261e]/5 px-4 py-3 text-sm text-[#8c1d16]">{failure.message}</p>}
      {failure?.fallback && <WhatsAppFallback saved={false} message={message} onRetry={() => void submit()} retrying={sending} />}
    </form>,
  ];

  const titles = [
    "Which domain is your project in?", "What kind of project do you need?", "Tell us about your course", "Any technology preferences?",
    "What should your project do?", "Projects that match your requirements", "Where should we send your proposal?",
  ];

  return (
    <div className="glass-light mx-auto max-w-5xl overflow-hidden">
      <div className="h-1.5 bg-paper-2" role="progressbar" aria-label="Wizard progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
        <div className="h-full bg-violet transition-[width] duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>
      <ol className="hidden flex-wrap gap-x-5 gap-y-1 border-b border-line px-6 py-3 md:flex" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} className={`t-meta ${i === step ? "text-ink" : i < step ? "text-violet-ink" : "text-muted"}`} aria-current={i === step ? "step" : undefined}>{i < step ? "✓ " : `${i + 1}. `}{s}</li>)}
      </ol>
      <div className="p-5 sm:p-8 md:p-10">
        <p className="t-meta text-muted">Step {step + 1} of {STEPS.length}{baseItem && step < 5 ? ` · starting from “${baseItem.title}”` : ""}</p>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16 }} transition={{ duration: 0.22 }}>
            <h2 ref={headRef} tabIndex={-1} className="t-h2 mt-2 outline-none [overflow-wrap:anywhere]">{titles[step]}</h2>
            <div className="mt-7">{body[step]}</div>
          </motion.div>
        </AnimatePresence>
        {a.technologies.length > 0 && step === 3 && (
          <p className="mt-4 text-sm text-ink-2">Selected: {a.technologies.map((t) => (
            <span key={t} className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-violet-soft px-2.5 py-0.5 text-violet-ink">{t}
              <button type="button" onClick={() => toggle("technologies", t)} aria-label={`Remove ${t}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/70"><X size={12} aria-hidden /></button></span>
          ))}</p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || sending}><ArrowLeft size={17} aria-hidden /> Back</button>
            {step > 0 && <button type="button" className="btn btn-quiet" disabled={sending} onClick={() => { setA(EMPTY_ANSWERS); setChosen(""); setRecs(null); setFailure(null); setStep(0); try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ } }}><RotateCcw size={16} aria-hidden /> Start over</button>}
          </div>
          {step < STEPS.length - 1
            ? <button type="button" className="btn btn-primary" disabled={!canNext || (step === 5 && !recs)} onClick={next}>{step === 4 ? "See recommendations" : step === 5 ? "Continue" : "Next"} <ArrowRight size={17} aria-hidden /></button>
            : <button type="submit" form={`${id}-contact`} className="btn btn-primary" disabled={sending}>{sending ? "Saving…" : "Submit my requirements"}</button>}
        </div>
      </div>
    </div>
  );
}
