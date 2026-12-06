"use client";
import { useEffect, useMemo, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { track } from "@/lib/analytics";

const DOMAINS = ["AI / Machine Learning", "Web Development", "Android", "IoT & Embedded", "Robotics", "Python / Java Application", "Other"] as const;
type Domain = (typeof DOMAINS)[number];

/** Domain-specific questions. Options are suggestions; "Other" text goes into specialNotes. */
const DOMAIN_FIELDS: Record<Domain, { key: string; label: string; options: string[] }[]> = {
  "AI / Machine Learning": [
    { key: "algorithms", label: "Algorithms / model type", options: ["CNN", "RNN / LSTM", "Transformer", "Random Forest", "SVM", "Regression", "Clustering", "Reinforcement learning"] },
    { key: "dataset", label: "Dataset", options: ["I have a dataset", "Need help finding a dataset", "Collect my own data"] },
    { key: "deployment", label: "Deployment", options: ["Web app", "Android app", "Desktop app", "API only", "Not required"] },
  ],
  "Web Development": [
    { key: "frontend", label: "Frontend", options: ["React", "Next.js", "Angular", "Vue", "HTML/CSS/JS"] },
    { key: "backend", label: "Backend", options: ["Spring Boot", "Node.js", "Django", "Flask", "PHP"] },
    { key: "database", label: "Database", options: ["MySQL", "PostgreSQL", "MongoDB", "Firebase"] },
    { key: "hosting", label: "Hosting / deployment", options: ["Not required", "Cloud (AWS/Azure)", "Shared hosting", "Docker"] },
  ],
  Android: [
    { key: "language", label: "Language", options: ["Kotlin", "Java", "Flutter", "React Native"] },
    { key: "device", label: "Device features", options: ["Camera", "GPS / maps", "Bluetooth", "Sensors", "Notifications", "Biometrics"] },
    { key: "integrations", label: "Integrations", options: ["Firebase", "REST API", "Payment-free cloud sync", "IoT device"] },
  ],
  "IoT & Embedded": [
    { key: "controller", label: "Microcontroller / board", options: ["Arduino", "ESP32", "ESP8266", "Raspberry Pi", "STM32"] },
    { key: "sensors", label: "Sensors & components", options: ["Temperature / humidity", "Ultrasonic", "RFID", "GPS", "Gas", "Pulse / ECG", "Camera", "Relay / motor driver"] },
    { key: "connectivity", label: "Connectivity", options: ["Wi-Fi", "Bluetooth", "GSM", "LoRa", "None"] },
  ],
  Robotics: [
    { key: "controller", label: "Controller", options: ["Arduino", "Raspberry Pi", "STM32", "PLC"] },
    { key: "actuators", label: "Motors / actuators", options: ["DC motors", "Servo motors", "Stepper motors", "Pneumatic"] },
    { key: "mechanical", label: "Mechanical parts", options: ["Robotic arm", "Wheeled chassis", "Gripper", "Custom frame"] },
    { key: "sensors", label: "Sensors", options: ["Ultrasonic", "IR", "Camera", "IMU", "Encoders"] },
  ],
  "Python / Java Application": [
    { key: "language", label: "Language", options: ["Python", "Java"] },
    { key: "type", label: "Application type", options: ["Desktop", "Web", "Automation", "Data analytics", "Game", "Security tool"] },
    { key: "database", label: "Database", options: ["MySQL", "SQLite", "MongoDB", "None"] },
  ],
  Other: [],
};

const MAX_MB = 10;
const ALLOWED = ["application/pdf", "image/png", "image/jpeg", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];

const schema = z.object({
  degree: z.string().min(1, "Select your degree"),
  branch: z.string().min(2, "Enter your branch"),
  semester: z.string().min(1, "Select semester / year"),
  domain: z.string().min(1, "Select a domain"),
  projectType: z.string().min(1, "Select a project type"),
  mode: z.enum(["existing", "new"]),
  topic: z.string().min(3, "Enter a topic or idea"),
  languages: z.string().optional(),
  features: z.string().optional(),
  software: z.string().optional(),
  hardware: z.string().optional(),
  university: z.string().optional(),
  guide: z.string().optional(),
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  mobile: z.string().regex(/^[+\d][\d\s-]{8,14}$/, "Enter a valid mobile number"),
  contactPref: z.string().min(1),
  consent: z.boolean().refine((v) => v, "Consent is required to submit"),
});
type V = z.infer<typeof schema>;

const STEPS: { id: string; title: string; fields: FieldPath<V>[] }[] = [
  { id: "academic", title: "Academic details", fields: ["degree", "branch", "semester"] },
  { id: "domain", title: "Project domain & type", fields: ["domain", "projectType"] },
  { id: "idea", title: "Your idea", fields: ["mode", "topic"] },
  { id: "tech", title: "Technology details", fields: [] },
  { id: "req", title: "Requirements", fields: [] },
  { id: "college", title: "College & guide", fields: [] },
  { id: "files", title: "Reference documents", fields: [] },
  { id: "contact", title: "Contact details", fields: ["name", "email", "mobile", "contactPref"] },
  { id: "review", title: "Review & submit", fields: ["consent"] },
];
const DRAFT = "tps-custom-draft";

export default function CustomProjectWizard({ base, initialTopic }: { base?: string; initialTopic?: string }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<Record<string, string[]>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: true; ref?: string } | { ok: false; msg: string } | null>(null);

  const f = useForm<V>({ resolver: zodResolver(schema), mode: "onTouched", defaultValues: { mode: base || initialTopic ? "existing" : "new", topic: initialTopic || base || "", contactPref: "WhatsApp", consent: false } });
  const { register, trigger, watch, getValues, reset, formState: { errors, isSubmitting } } = f;
  const domain = watch("domain") as Domain | "";

  // Save progress (text only; files cannot be persisted by the browser)
  useEffect(() => {
    try { const raw = localStorage.getItem(DRAFT); if (raw && !initialTopic) { const d = JSON.parse(raw); reset({ ...getValues(), ...d.values, consent: false }); setDetails(d.details ?? {}); setStep(Math.min(d.step ?? 0, 7)); } } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const sub = watch((values) => { try { localStorage.setItem(DRAFT, JSON.stringify({ values: { ...values, consent: false }, details, step })); } catch {} });
    return () => sub.unsubscribe();
  }, [watch, details, step]);
  useEffect(() => { try { const v = getValues(); localStorage.setItem(DRAFT, JSON.stringify({ values: { ...v, consent: false }, details, step })); } catch {} }, [details, step, getValues]);

  const fields = useMemo(() => (domain ? DOMAIN_FIELDS[domain as Domain] ?? [] : []), [domain]);
  const toggle = (k: string, o: string) => setDetails((d) => ({ ...d, [k]: d[k]?.includes(o) ? d[k].filter((x) => x !== o) : [...(d[k] ?? []), o] }));

  async function next() {
    if (STEPS[step].fields.length && !(await trigger(STEPS[step].fields))) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1)); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function pickFiles(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list); const bad = incoming.find((x) => !ALLOWED.includes(x.type) || x.size > MAX_MB * 1024 * 1024);
    if (bad) return setFileErr(`“${bad.name}” is not allowed. Use PDF, Word, PowerPoint or PNG/JPG files up to ${MAX_MB} MB.`);
    if (files.length + incoming.length > 5) return setFileErr("You can attach up to 5 files.");
    setFileErr(null); setFiles((p) => [...p, ...incoming]);
  }

  async function submit() {
    if (!(await trigger(["consent"]))) return;
    const v = getValues();
    const fd = new FormData();
    const { consent: _c, ...payload } = v;
    fd.append("payload", new Blob([JSON.stringify({ ...payload, domainDetails: details, baseProject: base, consentGiven: true })], { type: "application/json" }));
    files.forEach((x) => fd.append("files", x));
    const r = await api.post<{ referenceId?: string; reference?: string }>(E.customRequest, fd, { timeoutMs: 60000 });
    if (r.ok) { try { localStorage.removeItem(DRAFT); } catch {} track("custom_request_submit"); setResult({ ok: true, ref: r.data?.referenceId ?? r.data?.reference }); }
    else setResult({ ok: false, msg: r.error });
  }

  if (result?.ok)
    return (
      <div role="status" className="rounded-3xl bg-ivory p-10 md:p-14">
        <p className="eyebrow !text-cobalt">Submitted</p>
        <h2 className="h2 mt-3">Your project brief is in.</h2>
        {result.ref && <p className="mt-4 font-mono">Reference ID: <strong>{result.ref}</strong></p>}
        <p className="mt-4 max-w-xl text-slate-soft">We will review your requirements and reach out using your preferred contact method.</p>
        <Link href="/projects" className="btn btn-dark mt-8">Browse projects</Link>
      </div>
    );

  const Err = ({ n }: { n: keyof V }) => (errors[n] ? <p role="alert" className="err">{String(errors[n]?.message)}</p> : null);
  const val = getValues();
  const summary: [string, string | undefined][] = [
    ["Degree", val.degree], ["Branch", val.branch], ["Semester / year", val.semester], ["Domain", val.domain], ["Project type", val.projectType],
    ["Idea", `${val.mode === "existing" ? "Existing: " : "New: "}${val.topic}`], ["Languages / frameworks", val.languages], ["Features", val.features], ["Software", val.software], ["Hardware", val.hardware],
    ["University format", val.university], ["Guide instructions", val.guide], ["Name", val.name], ["Email", val.email], ["Mobile", val.mobile], ["Preferred contact", val.contactPref],
    ...Object.entries(details).filter(([, a]) => a.length).map(([k, a]) => [fields.find((x) => x.key === k)?.label ?? k, a.join(", ")] as [string, string]),
    ["Attachments", files.map((x) => x.name).join(", ") || undefined],
  ];

  return (
    <div>
      <div className="mb-8" role="group" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step].title}`}>
        <div className="flex items-center justify-between text-sm"><span className="font-mono text-slate-soft">Step {step + 1} / {STEPS.length}</span><span className="text-slate-soft">Progress is saved on this device</span></div>
        <div className="mt-3 h-1 overflow-hidden rounded bg-ink/10"><div className="h-full bg-cobalt transition-all duration-300" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
        <ol className="mt-4 hidden flex-wrap gap-2 md:flex">{STEPS.map((s, i) => <li key={s.id}><button type="button" onClick={() => i <= step && setStep(i)} disabled={i > step} className={`rounded-full px-3 py-1 text-xs ${i === step ? "bg-ink text-white" : i < step ? "bg-ink/10" : "text-slate-soft"}`}>{s.title}</button></li>)}</ol>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); step === STEPS.length - 1 ? submit() : next(); }} noValidate className="rounded-3xl border hairline bg-ivory p-6 md:p-10">
        <h2 className="text-3xl">{STEPS[step].title}</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {step === 0 && (<>
            <div><label className="label" htmlFor="degree">Degree</label><select id="degree" className="field" {...register("degree")}><option value="">Select</option>{["BE / BTech", "Diploma", "BCA", "MCA", "MTech", "Other"].map((d) => <option key={d}>{d}</option>)}</select><Err n="degree" /></div>
            <div><label className="label" htmlFor="branch">Engineering branch</label><input id="branch" className="field" placeholder="e.g. Computer Engineering" {...register("branch")} /><Err n="branch" /></div>
            <div><label className="label" htmlFor="semester">Semester / year</label><select id="semester" className="field" {...register("semester")}><option value="">Select</option>{["Year 1", "Year 2", "Year 3", "Final year", "Sem 5", "Sem 6", "Sem 7", "Sem 8"].map((d) => <option key={d}>{d}</option>)}</select><Err n="semester" /></div>
          </>)}
          {step === 1 && (<>
            <fieldset className="md:col-span-2"><legend className="label">Project domain</legend><div className="flex flex-wrap gap-2">{DOMAINS.map((d) => <label key={d} className="chip has-[:checked]:bg-ink has-[:checked]:text-white"><input type="radio" value={d} className="sr-only" {...register("domain")} />{d}</label>)}</div><Err n="domain" /></fieldset>
            <div><label className="label" htmlFor="projectType">Project type</label><select id="projectType" className="field" {...register("projectType")}><option value="">Select</option>{["Mini project", "Major project", "Final-year project", "Research / paper"].map((d) => <option key={d}>{d}</option>)}</select><Err n="projectType" /></div>
          </>)}
          {step === 2 && (<>
            <fieldset className="md:col-span-2"><legend className="label">Is this based on…</legend><div className="flex gap-2">{(["existing", "new"] as const).map((m) => <label key={m} className="chip has-[:checked]:bg-ink has-[:checked]:text-white"><input type="radio" value={m} className="sr-only" {...register("mode")} />{m === "existing" ? "An existing project from the catalogue" : "My own new idea"}</label>)}</div></fieldset>
            <div className="md:col-span-2"><label className="label" htmlFor="topic">Topic or idea</label><textarea id="topic" rows={4} className="field" {...register("topic")} /><Err n="topic" /></div>
          </>)}
          {step === 3 && (fields.length ? fields.map((fl) => (
            <fieldset key={fl.key} className="md:col-span-2"><legend className="label">{fl.label}</legend><div className="flex flex-wrap gap-2">{fl.options.map((o) => <button type="button" key={o} className="chip" aria-pressed={!!details[fl.key]?.includes(o)} onClick={() => toggle(fl.key, o)}>{o}</button>)}</div></fieldset>
          )) : <p className="text-slate-soft md:col-span-2">No domain-specific questions for this selection — continue to the next step.</p>)}
          {step === 3 && <div className="md:col-span-2"><label className="label" htmlFor="languages">Languages / frameworks (optional)</label><input id="languages" className="field" {...register("languages")} /></div>}
          {step === 4 && (<>
            <div className="md:col-span-2"><label className="label" htmlFor="features">Required features and modules</label><textarea id="features" rows={4} className="field" {...register("features")} /></div>
            <div><label className="label" htmlFor="software">Software requirements</label><textarea id="software" rows={3} className="field" {...register("software")} /></div>
            <div><label className="label" htmlFor="hardware">Hardware, sensors and components</label><textarea id="hardware" rows={3} className="field" {...register("hardware")} /></div>
          </>)}
          {step === 5 && (<>
            <div><label className="label" htmlFor="university">University / format requirements</label><textarea id="university" rows={4} className="field" {...register("university")} /></div>
            <div><label className="label" htmlFor="guide">Guide instructions</label><textarea id="guide" rows={4} className="field" {...register("guide")} /></div>
          </>)}
          {step === 6 && (
            <div className="md:col-span-2">
              <label className="label" htmlFor="files">Attach up to 5 files (PDF, Word, PowerPoint, PNG/JPG · max {MAX_MB} MB each)</label>
              <input id="files" type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg" className="field" onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
              {fileErr && <p role="alert" className="err">{fileErr}</p>}
              <ul className="mt-4 space-y-2">{files.map((x, i) => <li key={i} className="flex items-center justify-between rounded-lg border hairline px-3 py-2 text-sm">{x.name} <button type="button" className="underline" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}>Remove</button></li>)}</ul>
              <p className="mt-3 text-xs text-slate-soft">Files are validated here and re-validated by the server on upload.</p>
            </div>
          )}
          {step === 7 && (<>
            <div><label className="label" htmlFor="name">Full name</label><input id="name" autoComplete="name" className="field" {...register("name")} /><Err n="name" /></div>
            <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="field" {...register("email")} /><Err n="email" /></div>
            <div><label className="label" htmlFor="mobile">Mobile / WhatsApp number</label><input id="mobile" type="tel" autoComplete="tel" className="field" {...register("mobile")} /><Err n="mobile" /></div>
            <div><label className="label" htmlFor="contactPref">Preferred contact method</label><select id="contactPref" className="field" {...register("contactPref")}>{["WhatsApp", "Phone call", "Email"].map((d) => <option key={d}>{d}</option>)}</select></div>
          </>)}
          {step === 8 && (<div className="md:col-span-2">
            <dl className="divide-y hairline rounded-2xl border hairline bg-paper">{summary.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr]"><dt className="text-sm text-slate-soft">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
            <label className="mt-6 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#580070]" {...register("consent")} /><span>I agree to be contacted about this request and to my details and files being processed as described in the <Link href="/privacy-policy" className="underline">Privacy Policy</Link>.</span></label><Err n="consent" />
            {result && !result.ok && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">Submission failed: {result.msg} Your answers are still here — please try again.</p>}
          </div>)}
        </div>
        <div className="mt-10 flex items-center justify-between">
          <button type="button" className="btn btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</button>
          {step < STEPS.length - 1 ? <button type="submit" className="btn btn-primary">Continue</button> : <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Submitting…" : "Submit Requirements"}</button>}
        </div>
      </form>
    </div>
  );
}
