"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import { track } from "@/lib/analytics";
import { waUrl } from "@/lib/whatsapp";
import { useWhatsAppNumber } from "@/components/whatsapp/WhatsApp";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name"),
  email: z.string().trim().email("Enter a valid email address"),
  mobile: z.string().trim().regex(/^[+\d][\d\s-]{8,14}$/, "Enter a valid mobile number"),
  branch: z.string().optional(),
  projectType: z.string().optional(),
  description: z.string().trim().min(15, "Tell us a little more (at least 15 characters)"),
  consent: z.boolean().refine((v) => v === true, "Please accept to continue"),
});
type V = z.infer<typeof schema>;
type Opt = { name: string; slug: string };

/** Defined outside the form so inputs are not remounted on every validation re-render. */
function Field({ id, label, children, error, optional }: { id: string; label: string; children: React.ReactNode; error?: string; optional?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {error && <p id={`${id}-err`} role="alert" className="err">{error}</p>}
    </div>
  );
}

export default function EnquiryForm({ branches, projectSlug, subject }: { branches: Opt[]; domains?: Opt[]; projectSlug?: string; subject?: string }) {
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting }, reset } = useForm<V>({ resolver: zodResolver(schema), defaultValues: { consent: false } });
  const waNumber = useWhatsAppNumber();
  const [state, setState] = useState<{ kind: "idle" } | { kind: "ok"; ref?: string } | { kind: "error"; msg: string }>({ kind: "idle" });

  async function onSubmit(v: V) {
    setState({ kind: "idle" });
    const { consent: _c, ...rest } = v;
    const r = await api.post<{ referenceId?: string; reference?: string }>(E.enquiry, { ...rest, domain: subject, projectSlug, consentGiven: true });
    if (r.ok) { track("enquiry_submit", projectSlug ?? subject); setState({ kind: "ok", ref: r.data?.referenceId ?? r.data?.reference }); reset(); }
    else setState({ kind: "error", msg: r.error });
  }

  if (state.kind === "ok")
    return (
      <div role="status" className="rounded-2xl bg-emerald-soft p-8">
        <p className="font-display text-2xl font-semibold">Thank you — your enquiry has been received.</p>
        {state.ref && <p className="mt-2 font-mono text-sm">Reference: {state.ref}</p>}
        <p className="mt-3 text-ink-2">We will get back to you on the contact details you provided.</p>
      </div>
    );

  const desc = (id: string, has: boolean) => (has ? { "aria-describedby": `${id}-err`, "aria-invalid": true } : {});
  const fallbackMsg = () => {
    const v = getValues();
    return `Hi, I'm ${v.name || "a student"}${v.branch ? ` (${v.branch})` : ""}. ${subject ? `About: ${subject}. ` : ""}${v.description ?? ""}`.trim();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
      <Field id="name" label="Full name" error={errors.name?.message}><input id="name" autoComplete="name" className="field" {...desc("name", !!errors.name)} {...register("name")} /></Field>
      <Field id="mobile" label="Mobile / WhatsApp" error={errors.mobile?.message}><input id="mobile" type="tel" inputMode="tel" autoComplete="tel" className="field" {...desc("mobile", !!errors.mobile)} {...register("mobile")} /></Field>
      <Field id="email" label="Email" error={errors.email?.message}><input id="email" type="email" autoComplete="email" className="field" {...desc("email", !!errors.email)} {...register("email")} /></Field>
      <Field id="branch" label="Branch" optional>
        <select id="branch" className="field" {...register("branch")}><option value="">Select branch</option>{branches.map((b) => <option key={b.slug} value={b.name}>{b.name}</option>)}</select>
      </Field>
      <div className="sm:col-span-2">
        <Field id="projectType" label="I am interested in" optional>
          <select id="projectType" className="field" {...register("projectType")}><option value="">Select one</option>{["Final-year project", "Mini project", "Documentation (report / PPT)", "IEEE paper implementation", "Internship", "Workshop / training", "Other"].map((o) => <option key={o}>{o}</option>)}</select>
        </Field>
      </div>
      <div className="sm:col-span-2"><Field id="description" label="What do you need?" error={errors.description?.message}><textarea id="description" rows={4} className="field" placeholder="Your topic or idea, college requirements, deadline…" {...desc("description", !!errors.description)} {...register("description")} /></Field></div>
      <div className="sm:col-span-2">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#702b70]" {...register("consent")} />
          <span>I agree to be contacted about this enquiry and to the processing of my details as described in the <Link href="/privacy-policy" className="link">Privacy Policy</Link>.</span>
        </label>
        {errors.consent && <p role="alert" className="err">{errors.consent.message}</p>}
      </div>
      {state.kind === "error" && (
        <div role="alert" className="rounded-xl border border-coral/40 bg-coral-soft p-4 text-sm sm:col-span-2">
          <p className="font-semibold text-coral-ink">We couldn&rsquo;t send your enquiry: {state.msg}</p>
          <p className="mt-1 text-ink-2">Your details are still in the form. You can try again, or send the same message on WhatsApp.</p>
          <a href={waUrl(fallbackMsg(), waNumber)} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-sm mt-3">Send on WhatsApp instead</a>
        </div>
      )}
      <div className="sm:col-span-2"><button className="btn btn-primary w-full sm:w-auto" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send enquiry"}</button></div>
    </form>
  );
}
