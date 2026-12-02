"use client";
import Link from "next/link";
import { useMemo, useRef, useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import ProjectCard from "@/components/projects/ProjectCard";
import { WhatsAppCTA } from "@/components/whatsapp/WhatsApp";
import type { DiscoveryItem } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";
import { BRANCH_OPTIONS, BUILDS, EXPERIENCE, INTERESTS, INTEREST_TOPIC_CATEGORIES, LANGUAGE_OPTIONS, LEVELS, matchProjects, type FinderAnswers } from "@/lib/finder";

const EMPTY: FinderAnswers = { level: "", branch: "", languages: [], interests: [], experience: "", build: "" };
type Step = { key: keyof FinderAnswers; title: string; help: string; multi?: boolean; options: { v: string; label: string; hint?: string }[] };

const STEPS: Step[] = [
  { key: "level", title: "Which project are you working on?", help: "This helps size the recommendation.", options: LEVELS },
  { key: "branch", title: "What is your branch?", help: "Some departments expect hardware; others prefer software.", options: BRANCH_OPTIONS.map((b) => ({ v: b, label: b })) },
  { key: "interests", title: "What would you enjoy building?", help: "Pick as many as you like.", multi: true, options: INTERESTS },
  { key: "languages", title: "Which languages do you know or want to use?", help: "Pick any — or skip if you have no preference.", multi: true, options: LANGUAGE_OPTIONS.map((s) => ({ v: s, label: TECH.find((t) => t.slug === s)?.name ?? s })) },
  { key: "experience", title: "How much coding experience do you have?", help: "Be honest — it's for you.", options: EXPERIENCE },
  { key: "build", title: "Software-only, or with hardware?", help: "Hardware projects need components such as boards and sensors.", options: BUILDS },
];

export default function ProjectFinder({ items, initialLevel }: { items: DiscoveryItem[]; initialLevel?: string }) {
  const startLevel = LEVELS.some((l) => l.v === initialLevel) ? initialLevel! : "";
  const [a, setA] = useState<FinderAnswers>({ ...EMPTY, level: startLevel });
  const [step, setStep] = useState(startLevel ? 1 : 0);
  const done = step >= STEPS.length;
  const headRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    headRef.current?.focus();
  }, [step]);

  const results = useMemo(() => (done ? matchProjects(items, a) : []), [done, items, a]);
  const cur = STEPS[step];

  const select = (k: keyof FinderAnswers, v: string, multi?: boolean) => {
    setA((prev) => {
      if (multi) { const list = prev[k] as string[]; return { ...prev, [k]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] }; }
      return { ...prev, [k]: v };
    });
  };
  const value = cur ? a[cur.key] : null;
  const answered = cur ? (Array.isArray(value) ? value.length > 0 : !!value) : true;

  if (done) {
    const topicCats = [...new Set(a.interests.flatMap((i) => INTEREST_TOPIC_CATEGORIES[i] ?? []))];
    return (
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 ref={headRef} tabIndex={-1} className="t-h2 outline-none">{results.length ? `${results.length} project${results.length === 1 ? "" : "s"} fit your answers` : "No close match in the catalogue"}</h2>
            <p className="mt-2 text-ink-2">Ranked by how many of your answers each project matches. Every reason comes from the project&rsquo;s listed track, branch and technologies.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {results.length > 0 && <WhatsAppCTA ctx={{ kind: "finder", titles: results.slice(0, 3).map((m) => m.p.title) }} label="Discuss my matches on WhatsApp" />}
            <button type="button" className="btn btn-ghost" onClick={() => setStep(STEPS.length - 1)}><ArrowLeft size={17} aria-hidden /> Change answers</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setA(EMPTY); setStep(0); }}><RotateCcw size={17} aria-hidden /> Start over</button>
          </div>
        </div>

        {results.length > 0 && (
          <ol className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {results.slice(0, 9).map((m, i) => (
              <li key={m.p.slug}>
                <ProjectCard p={m.p} reason={
                  <div className="rounded-xl bg-plum-soft/70 p-3 text-sm">
                    <p className="t-meta mb-1.5 font-medium text-plum">{i === 0 ? "Best match · " : ""}Why it fits</p>
                    <ul className="space-y-1">{m.reasons.map((r) => <li key={r} className="flex gap-2"><span aria-hidden className="text-plum">✓</span>{r}</li>)}</ul>
                    {m.cautions.length > 0 && <ul className="mt-2 space-y-1 border-t border-plum-line pt-2 text-ink-2">{m.cautions.map((r) => <li key={r} className="flex gap-2"><span aria-hidden>!</span>{r}</li>)}</ul>}
                  </div>
                } />
              </li>
            ))}
          </ol>
        )}

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-card p-6">
            <h3 className="t-h3">Want more options?</h3>
            <p className="mt-2 text-ink-2">The Idea Lab has 668 topic ideas{topicCats.length ? " in the areas you picked" : ""}.</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {(topicCats.length ? topicCats : ["IoT", "Android", "AI & Machine Learning"]).map((c) => <li key={c}><Link className="chip" href={`/project-topics?category=${encodeURIComponent(c)}`}>{c}</Link></li>)}
            </ul>
          </div>
          <div className="rounded-2xl bg-night p-6 text-white on-dark">
            <h3 className="t-h3">Have your own idea?</h3>
            <p className="mt-2 text-white/75">Describe what you want to build and what your college expects — we&rsquo;ll suggest the right stack.</p>
            <Link href="/custom-project" className="btn mt-4 bg-saffron text-ink hover:bg-[#f0c75a]">Share your idea</Link>
          </div>
        </div>

        <details className="mt-8 rounded-2xl border border-line bg-card p-5">
          <summary className="cursor-pointer font-semibold">How matching works</summary>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-ink-2">
            <li>+4 when the project&rsquo;s track matches an interest you picked.</li>
            <li>+3 for each language you picked that the project uses.</li>
            <li>+3 when the project is listed under your branch; +2 for hardware projects if your branch is E&amp;TC, Electrical or Instrumentation.</li>
            <li>+3 / +2 when the build type matches your choice; projects of the other build type are excluded.</li>
            <li>Beginners and mini projects: +2 for stacks of three or fewer technologies. Confident: +2 for richer or advanced stacks.</li>
            <li>Only projects with at least one reason are shown. Nothing is based on popularity, ratings or paid placement.</li>
          </ul>
        </details>
      </div>
    );
  }

  return (
    <div className="glass-light mx-auto max-w-3xl overflow-hidden">
      <div className="h-1.5 bg-paper-2" role="progressbar" aria-label="Finder progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
        <div className="h-full bg-plum transition-[width] duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>
      <div className="p-6 md:p-10">
        <p className="t-meta text-muted">Question {step + 1} of {STEPS.length}</p>
        <AnimatePresence mode="wait">
          <motion.fieldset key={cur.key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.22 }} className="mt-2">
            <legend className="contents">
              <h2 ref={headRef} tabIndex={-1} className="t-h2 outline-none">{cur.title}</h2>
            </legend>
            <p className="mt-2 text-ink-2">{cur.help}</p>
            <div className={`mt-7 grid gap-3 ${cur.options.length > 4 ? "sm:grid-cols-2" : ""}`}>
              {cur.options.map((o) => {
                const checked = cur.multi ? (a[cur.key] as string[]).includes(o.v) : a[cur.key] === o.v;
                return (
                  <label key={o.v} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-plum ${checked ? "border-plum bg-plum-soft" : "border-line-strong bg-card hover:border-ink"}`}>
                    <input type={cur.multi ? "checkbox" : "radio"} name={cur.key} value={o.v} checked={checked} onChange={() => select(cur.key, o.v, cur.multi)} className="sr-only" />
                    <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center border-2 ${cur.multi ? "rounded-md" : "rounded-full"} ${checked ? "border-plum bg-plum" : "border-line-strong"}`}>{checked && <span className={`bg-white ${cur.multi ? "h-2 w-2 rounded-sm" : "h-2 w-2 rounded-full"}`} />}</span>
                    <span><span className="block font-semibold">{o.label}</span>{o.hint && <span className="block text-sm text-muted">{o.hint}</span>}</span>
                  </label>
                );
              })}
            </div>
          </motion.fieldset>
        </AnimatePresence>
        <div className="mt-8 flex items-center justify-between gap-3">
          <button type="button" className="btn btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ArrowLeft size={17} aria-hidden /> Back</button>
          <div className="flex items-center gap-3">
            {!answered && (cur.multi || cur.key === "branch") && <button type="button" className="link text-sm" onClick={() => setStep((s) => s + 1)}>Skip</button>}
            <button type="button" className="btn btn-primary" disabled={!answered} onClick={() => setStep((s) => s + 1)}>
              {step === STEPS.length - 1 ? "See my matches" : "Next"} <ArrowRight size={17} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
