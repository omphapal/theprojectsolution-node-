"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";

const schema = z.object({
  name: z.string().min(2, "Please enter your name"),
  email: z.string().email("Enter a valid email address"),
  mobile: z.string().regex(/^[+\d][\d\s-]{8,14}$/, "Enter a valid mobile number"),
  branch: z.string().optional(),
  domain: z.string().optional(),
  projectType: z.string().optional(),
  description: z.string().min(15, "Tell us a little more (at least 15 characters)"),
  additional: z.string().optional(),
  consent: z.boolean().refine((v) => v === true, "Please accept to continue"),
});
type V = z.infer<typeof schema>;
type Opt = { name: string; slug: string };

export default function EnquiryForm({ branches, domains, projectSlug }: { branches: Opt[]; domains: Opt[]; projectSlug?: string }) {
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm<V>({ resolver: zodResolver(schema), defaultValues: { consent: false } });
  const [state, setState] = useState<{ kind: "idle" } | { kind: "ok"; ref?: string } | { kind: "error"; msg: string }>({ kind: "idle" });

  async function onSubmit(v: V) {
    setState({ kind: "idle" });
    const { consent: _c, ...rest } = v;
    const r = await api.post<{ referenceId?: string; reference?: string }>(E.enquiry, { ...rest, projectSlug, consentGiven: true });
    if (r.ok) { setState({ kind: "ok", ref: r.data?.referenceId ?? r.data?.reference }); reset(); }
    else setState({ kind: "error", msg: r.error });
  }

  if (state.kind === "ok")
    return (
      <div role="status" className="rounded-2xl bg-ivory p-8">
        <p className="text-2xl font-semibold">Thank you — your brief has been received.</p>
        {state.ref && <p className="mt-2 font-mono text-sm">Reference: {state.ref}</p>}
        <p className="mt-3 text-slate-soft">We will review it and get back to you on the contact details you provided.</p>
      </div>
    );

  const F = ({ id, label, children, error }: { id: string; label: string; children: React.ReactNode; error?: string }) => (
    <div><label htmlFor={id} className="label">{label}</label>{children}{error && <p id={`${id}-err`} role="alert" className="err">{error}</p>}</div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
      <F id="name" label="Name" error={errors.name?.message}><input id="name" autoComplete="name" className="field" aria-invalid={!!errors.name} {...register("name")} /></F>
      <F id="email" label="Email" error={errors.email?.message}><input id="email" type="email" autoComplete="email" className="field" aria-invalid={!!errors.email} {...register("email")} /></F>
      <F id="mobile" label="Mobile number" error={errors.mobile?.message}><input id="mobile" type="tel" autoComplete="tel" className="field" aria-invalid={!!errors.mobile} {...register("mobile")} /></F>
      <F id="branch" label="Engineering branch">
        <select id="branch" className="field" {...register("branch")}><option value="">Select branch</option>{branches.map((b) => <option key={b.slug} value={b.name}>{b.name}</option>)}</select>
      </F>
      <F id="domain" label="Project domain">
        <select id="domain" className="field" {...register("domain")}><option value="">Select domain</option>{domains.map((b) => <option key={b.slug} value={b.name}>{b.name}</option>)}</select>
      </F>
      <F id="projectType" label="Project type">
        <select id="projectType" className="field" {...register("projectType")}><option value="">Select type</option>{["Mini project", "Major project", "Final-year project", "Research / paper", "Other"].map((o) => <option key={o}>{o}</option>)}</select>
      </F>
      <div className="sm:col-span-2"><F id="description" label="Project description" error={errors.description?.message}><textarea id="description" rows={4} className="field" aria-invalid={!!errors.description} {...register("description")} /></F></div>
      <div className="sm:col-span-2"><F id="additional" label="Additional requirements (optional)"><textarea id="additional" rows={2} className="field" {...register("additional")} /></F></div>
      <div className="sm:col-span-2">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#580070]" {...register("consent")} />
          <span>I agree to be contacted about this enquiry and to the processing of my details as described in the <Link href="/privacy-policy" className="underline">Privacy Policy</Link>.</span>
        </label>
        {errors.consent && <p role="alert" className="err">{errors.consent.message}</p>}
      </div>
      {state.kind === "error" && <p role="alert" className="err sm:col-span-2 rounded-lg bg-red-50 p-3 !text-sm">We couldn&rsquo;t send your brief: {state.msg} Please try again.</p>}
      <div className="sm:col-span-2"><button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Submit Requirements"}</button></div>
    </form>
  );
}
