"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { E } from "@/lib/api/endpoints";
import type { Project } from "@/lib/api/types";
import ProjectCard from "@/components/projects/ProjectCard";
import { Breadcrumbs, PageHero } from "@/components/ui/Bits";
import { readShortlist, updateShortlist } from "@/components/projects/ShortlistButton";

const CHANGE_EVENT = "tps-project-shortlist-change";

export default function ShortlistPage() {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    const sync = () => setSlugs(readShortlist());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    setLoading(true);
    if (slugs.length === 0) {
      setProjects([]);
      setUnavailable([]);
      setLoadErrors([]);
      setLoading(false);
      return () => controller.abort();
    }
    Promise.all(slugs.map(async (slug) => {
      const result = await api.get<Project>(E.project(slug), { signal: controller.signal, timeoutMs: 12000 });
      return result.ok ? { slug, project: result.data, status: 200 } : { slug, project: null, status: result.status };
    })).then((results) => {
      if (!current) return;
      setProjects(results.flatMap((item) => item.project ? [item.project] : []));
      setUnavailable(results.filter((item) => !item.project && item.status === 404).map((item) => item.slug));
      setLoadErrors(results.filter((item) => !item.project && item.status !== 404).map((item) => item.slug));
      setSelected((ids) => ids.filter((id) => results.some((item) => item.project?.slug === id)));
      setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [slugs]);

  const compared = useMemo(() => projects.filter((project) => selected.includes(project.slug)).slice(0, 3), [projects, selected]);
  const remove = (slug: string) => setStorageError(!updateShortlist(readShortlist().filter((item) => item !== slug)));
  const toggleCompare = (slug: string) => setSelected((current) => current.includes(slug) ? current.filter((item) => item !== slug) : current.length < 3 ? [...current, slug] : current);

  return <>
    <Breadcrumbs items={[{ name: "Project shortlist", path: "/shortlist" }]} />
    <PageHero eyebrow="Saved on this device" title="Your project shortlist" lead="Save published projects in this browser, then compare up to three using information supplied for each project." />
    <main className="container-x pb-20">
      <p className="mb-6 text-sm text-slate-soft">This shortlist is stored in this browser only. Clearing site data removes it; it is not linked to an account.</p>
      {loading && <p role="status" className="rounded-xl border hairline bg-white p-5 text-slate-soft">Loading saved project records…</p>}
      {!loading && slugs.length === 0 && <div className="rounded-2xl border hairline bg-ivory p-8"><h2 className="text-xl">No saved project records</h2><p className="mt-2 text-sm text-slate-soft">Browse the catalogue and choose “Save to shortlist” on any published project.</p><Link href="/projects" className="btn btn-primary mt-5">Explore projects</Link></div>}
      {storageError && <p role="alert" className="mb-5 rounded-xl border hairline bg-white p-4 text-sm">This browser could not update the shortlist. Check its storage settings.</p>}
      {unavailable.length > 0 && <div role="status" className="mb-5 rounded-xl border hairline bg-white p-4 text-sm"><p>Some saved projects are no longer available as published records.</p><ul className="mt-2 flex flex-wrap gap-2">{unavailable.map((slug) => <li key={slug} className="flex items-center gap-2 rounded-full bg-paper px-3 py-1"><code>{slug}</code><button type="button" className="underline" onClick={() => remove(slug)}>Remove</button></li>)}</ul></div>}
      {loadErrors.length > 0 && <p role="alert" className="mb-5 rounded-xl border hairline bg-white p-4 text-sm">Could not load {loadErrors.length} saved record{loadErrors.length === 1 ? "" : "s"}. Check the project service and refresh this page.</p>}
      {projects.length > 0 && <>
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{projects.map((project) => <article key={project.slug} className="rounded-2xl border hairline bg-white p-3"><ProjectCard p={project} /><div className="mt-4 flex items-center justify-between gap-3 border-t hairline pt-3"><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(project.slug)} onChange={() => toggleCompare(project.slug)} disabled={!selected.includes(project.slug) && selected.length >= 3} className="h-4 w-4 accent-cobalt" />Compare</label><button type="button" className="text-sm underline" onClick={() => remove(project.slug)}>Remove</button></div></article>)}</div>
        {projects.length >= 2 && <p className="mt-6 text-sm text-slate-soft">Select up to three projects to compare. Missing fields are shown as unavailable.</p>}
      </>}
      {compared.length >= 2 && <section className="mt-12" aria-labelledby="comparison-title"><h2 id="comparison-title" className="text-2xl">Project comparison</h2><div className="mt-4 overflow-x-auto rounded-2xl border hairline bg-white"><table className="min-w-[44rem] w-full text-left text-sm"><thead><tr className="border-b hairline"><th className="w-40 px-4 py-3 font-medium text-slate-soft">Information</th>{compared.map((project) => <th key={project.slug} className="px-4 py-3 align-top"><Link className="font-semibold hover:underline" href={`/projects/${project.slug}`}>{project.title}</Link></th>)}</tr></thead><tbody>
        {[
          ["Domain", (p: Project) => p.category], ["Branch", (p: Project) => p.branch], ["Project type", (p: Project) => p.projectType],
          ["Technologies", (p: Project) => p.technologies?.join(", ")], ["Hardware", (p: Project) => p.hardware?.join(", ")],
          ["Software", (p: Project) => p.software?.join(", ")], ["Documentation", (p: Project) => p.documentation?.map((document) => document.title).join(", ")],
          ["Overview", (p: Project) => p.abstract ?? p.description],
        ].map(([label, getValue]) => <tr key={label as string} className="border-b hairline last:border-0"><th scope="row" className="px-4 py-3 align-top font-medium text-slate-soft">{label as string}</th>{compared.map((project) => { const value = (getValue as (p: Project) => string | undefined)(project); return <td key={project.slug} className="max-w-sm px-4 py-3 align-top">{value || <span className="text-slate-soft">Not provided</span>}</td>; })}</tr>)}
        </tbody></table></div></section>}
    </main>
  </>;
}
