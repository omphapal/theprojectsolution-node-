"use client";

import MediaPicker from "./MediaPicker";
import { Children, cloneElement, isValidElement, useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qs } from "@/lib/api/client";
import { normalizeList, normalizePage } from "@/lib/api/services";
import { E } from "@/lib/api/endpoints";
import { slugify } from "@/lib/site";
import Photo from "@/components/ui/Photo";
import type { Project, ProjectDocument, ProjectStatus, Taxonomy, Technology } from "@/lib/api/types";

type FormProject = {
  id?: Project["id"];
  title: string;
  slug: string;
  abstract: string;
  description: string;
  category: string;
  branch: string;
  subcategory: string;
  projectType: string;
  hardwareSoftware: string;
  difficulty: string;
  technologies: string;
  programmingLanguages: string;
  tags: string;
  thumbnailUrl: string;
  thumbnailAlt: string;
  gallery: string;
  videoUrl: string;
  demoUrl: string;
  githubUrl: string;
  modelUrl: string;
  problemStatement: string;
  proposedSolution: string;
  objectives: string;
  applications: string;
  components: string;
  tools: string;
  systemArchitecture: string;
  workingPrinciple: string;
  learningOutcomes: string;
  features: string;
  modules: string;
  hardware: string;
  software: string;
  documentation: string;
  relatedProjectIds: string[];
  featured: boolean;
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
};

type SaveMode = "draft" | "publish";
type SaveResult = { saved: Project | null; lifecycleError?: string };
type ApiFailure = Error & { status?: number };

const emptyForm = (): FormProject => ({
  title: "", slug: "", abstract: "", description: "", category: "", branch: "", subcategory: "", projectType: "", hardwareSoftware: "", difficulty: "",
  technologies: "", programmingLanguages: "", tags: "", thumbnailUrl: "", thumbnailAlt: "", gallery: "", videoUrl: "", demoUrl: "", githubUrl: "", modelUrl: "",
  problemStatement: "", proposedSolution: "", objectives: "", applications: "", components: "", tools: "", systemArchitecture: "", workingPrinciple: "", learningOutcomes: "", features: "", modules: "",
  hardware: "", software: "", documentation: "", relatedProjectIds: [], featured: false, seoTitle: "", metaDescription: "", canonicalUrl: "",
});

const lines = (value?: string[]) => (value ?? []).join("\n");
const splitLines = (value: string) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
const splitTags = (value: string) => value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);

function projectStatus(project: Project): ProjectStatus {
  const status = project.status?.toUpperCase();
  if (status === "PUBLISHED" || status === "UNPUBLISHED" || status === "ARCHIVED" || status === "DRAFT") return status;
  return project.published ? "PUBLISHED" : "DRAFT";
}

function formFromProject(project: Project): FormProject {
  return {
    id: project.id,
    title: project.title ?? "",
    slug: project.slug ?? "",
    abstract: project.abstract ?? "",
    description: project.description ?? "",
    category: project.category ?? "",
    branch: project.branch ?? "",
    subcategory: project.subcategory ?? "",
    projectType: project.projectType ?? "",
    hardwareSoftware: project.hardwareSoftware ?? "",
    difficulty: project.difficulty ?? "",
    technologies: (project.technologies ?? []).join(", "),
    programmingLanguages: (project.programmingLanguages ?? []).join(", "),
    tags: (project.tags ?? []).join(", "),
    thumbnailUrl: project.thumbnailUrl ?? "",
    thumbnailAlt: project.thumbnailAlt ?? "",
    gallery: (project.gallery ?? []).map((image) => [image.url, image.alt ?? "", image.caption ?? ""].join(" | ")).join("\n"),
    videoUrl: project.videoUrl ?? "",
    demoUrl: typeof project.demoUrl === "string" ? project.demoUrl : "",
    githubUrl: typeof project.githubUrl === "string" ? project.githubUrl : "",
    modelUrl: project.modelUrl ?? "",
    problemStatement: project.problemStatement ?? "",
    proposedSolution: project.proposedSolution ?? "",
    objectives: lines(project.objectives),
    applications: lines(project.applications),
    components: lines(project.components),
    tools: lines(project.tools),
    systemArchitecture: project.systemArchitecture ?? "",
    workingPrinciple: project.workingPrinciple ?? "",
    learningOutcomes: lines(project.learningOutcomes),
    features: lines(project.features),
    modules: lines(project.modules),
    hardware: lines(project.hardware),
    software: lines(project.software),
    documentation: (project.documentation ?? []).map((doc) => `${doc.title} | ${doc.url}`).join("\n"),
    relatedProjectIds: (project.relatedProjectIds ?? []).map(String),
    featured: project.featured === true,
    seoTitle: project.seoTitle ?? "",
    metaDescription: project.metaDescription ?? "",
    canonicalUrl: project.canonicalUrl ?? "",
  };
}

function parsePairRows(value: string, field: string) {
  return splitLines(value).map((row, index) => {
    const separator = row.indexOf("|");
    if (separator < 1 || separator === row.length - 1) {
      throw new Error(`${field}, line ${index + 1}: enter a value as “label | URL”.`);
    }
    return { label: row.slice(0, separator).trim(), url: row.slice(separator + 1).trim() };
  });
}

function parseGalleryRows(value: string, title: string) {
  return splitLines(value).map((row, index) => {
    const [url = "", alt = "", caption = ""] = row.split("|").map((part) => part.trim());
    if (!url || !/^https?:\/\//i.test(url)) throw new Error(`Gallery images, line ${index + 1}: enter an https:// image URL first.`);
    return { url, alt: alt || `${title} project image`, caption: caption || undefined };
  });
}

function toPayload(form: FormProject, domains: Taxonomy[]): Omit<Project, "id"> & { status: ProjectStatus; published: boolean } {
  const gallery = parseGalleryRows(form.gallery, form.title);
  const documentation: ProjectDocument[] = parsePairRows(form.documentation, "Project documents").map(({ label, url }) => ({ title: label, url }));
  const domain = domains.find((item) => item.name.toLowerCase() === form.category.trim().toLowerCase());
  const relatedProjectIds = form.relatedProjectIds.map((id) => /^\d+$/.test(id) ? Number(id) : id);

  return {
    title: form.title.trim(),
    slug: form.slug.trim(),
    abstract: form.abstract.trim() || undefined,
    description: form.description.trim() || undefined,
    category: form.category.trim() || undefined,
    categorySlug: domain?.slug ?? (form.category.trim() ? slugify(form.category.trim()) : undefined),
    branch: form.branch.trim() || undefined,
    subcategory: form.subcategory.trim() || undefined,
    projectType: form.projectType.trim() || undefined,
    hardwareSoftware: form.hardwareSoftware.trim() || undefined,
    difficulty: form.difficulty.trim() || undefined,
    technologies: splitTags(form.technologies),
    programmingLanguages: splitTags(form.programmingLanguages),
    tags: splitTags(form.tags),
    thumbnailUrl: form.thumbnailUrl.trim() || undefined,
    thumbnailAlt: form.thumbnailAlt.trim() || undefined,
    gallery,
    videoUrl: form.videoUrl.trim() || undefined,
    demoUrl: form.demoUrl.trim() || undefined,
    githubUrl: form.githubUrl.trim() || undefined,
    modelUrl: form.modelUrl.trim() || undefined,
    problemStatement: form.problemStatement.trim() || undefined,
    proposedSolution: form.proposedSolution.trim() || undefined,
    objectives: splitLines(form.objectives),
    applications: splitLines(form.applications),
    components: splitLines(form.components),
    tools: splitLines(form.tools),
    systemArchitecture: form.systemArchitecture.trim() || undefined,
    workingPrinciple: form.workingPrinciple.trim() || undefined,
    learningOutcomes: splitLines(form.learningOutcomes),
    features: splitLines(form.features),
    modules: splitLines(form.modules),
    hardware: splitLines(form.hardware),
    software: splitLines(form.software),
    documentation,
    relatedProjectIds,
    featured: form.featured,
    seoTitle: form.seoTitle.trim() || undefined,
    metaDescription: form.metaDescription.trim() || undefined,
    canonicalUrl: form.canonicalUrl.trim() || undefined,
    status: "DRAFT",
    published: false,
  };
}

function apiError(result: { error: string; status: number }): ApiFailure {
  return Object.assign(new Error(result.error), { status: result.status });
}

function errorText(error: unknown) {
  const status = (error as ApiFailure | null)?.status;
  if (status === 401 || status === 403) return "Your account does not have permission to manage projects.";
  if (status === 404) return "The Spring API does not expose this project-management operation yet. No success was recorded.";
  if (status === 409) return "That slug or project relationship already exists. Review the fields and try again.";
  return error instanceof Error ? error.message : "The project could not be saved.";
}

function updatedLabel(value?: string) {
  if (!value) return "—";
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? value : new Date(timestamp).toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function StatusBadge({ status }: { status: ProjectStatus }) {
  const style = status === "PUBLISHED" ? "bg-emerald-100 text-emerald-900" : status === "ARCHIVED" ? "bg-stone text-ink" : "bg-amber-100 text-amber-950";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>{status.toLowerCase()}</span>;
}

function labelControls(children: React.ReactNode, labelId: string): React.ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const element = child as React.ReactElement<{ children?: React.ReactNode }>;
    if (typeof element.type === "string" && ["input", "select", "textarea"].includes(element.type)) {
      return cloneElement(element as React.ReactElement<Record<string, unknown>>, { "aria-labelledby": labelId });
    }
    if (typeof element.type === "string" && element.props.children) {
      return cloneElement(element, { children: labelControls(element.props.children, labelId) });
    }
    return child;
  });
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  const labelId = useId();
  return <div><span id={labelId} className="label">{label}</span>{labelControls(children, labelId)}{hint && <p className="mt-1 text-xs text-slate-soft">{hint}</p>}</div>;
}

export default function ProjectManager() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sort, setSort] = useState("updated");
  const [form, setForm] = useState<FormProject | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [slugManual, setSlugManual] = useState(false);
  const [editorLoading, setEditorLoading] = useState(false);
  const [preview, setPreview] = useState<Project | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [relatedInput, setRelatedInput] = useState("");
  const [relatedSearch, setRelatedSearch] = useState("");
  const isDirty = !!form && JSON.stringify(form) !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeExit);
    return () => window.removeEventListener("beforeunload", warnBeforeExit);
  }, [isDirty]);

  const projectsQuery = useQuery({
    queryKey: ["admin", "projects", page, search, statusFilter, categoryFilter, sort],
    queryFn: async () => {
      const response = await api.get<unknown>(E.adminProjects + qs({ page, pageSize: 20, q: search, status: statusFilter === "ALL" ? undefined : statusFilter, category: categoryFilter, sort }), { timeoutMs: 15000 });
      if (!response.ok) throw apiError(response);
      return normalizePage<Project>(response.data, page, 20);
    },
  });

  const taxonomyQuery = useQuery({
    queryKey: ["admin", "project-taxonomy-options"],
    queryFn: async () => {
      const [domains, branches, technologies, types] = await Promise.all([
        api.get<unknown>(E.domains), api.get<unknown>(E.branches), api.get<unknown>(E.technologies), api.get<unknown>(E.projectTypes),
      ]);
      return {
        domains: domains.ok ? normalizeList<Taxonomy>(domains.data) : [],
        branches: branches.ok ? normalizeList<Taxonomy>(branches.data) : [],
        technologies: technologies.ok ? normalizeList<Technology | string>(technologies.data).map((item) => typeof item === "string" ? item : item.name) : [],
        types: types.ok ? normalizeList<Taxonomy>(types.data) : [],
      };
    },
  });

  const relatedQuery = useQuery({
    queryKey: ["admin", "projects", "related-picker", relatedSearch],
    enabled: !!form && relatedSearch.length > 0,
    queryFn: async () => {
      const response = await api.get<unknown>(E.adminProjects + qs({ page: 1, pageSize: 8, q: relatedSearch }), { timeoutMs: 10000 });
      if (!response.ok) throw apiError(response);
      return normalizePage<Project>(response.data, 1, 8);
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, action, value }: { id: string; action: "publish" | "status"; value: boolean | ProjectStatus }) => {
      const response = action === "publish"
        ? await api.patch<unknown>(E.adminProjectPublish(id), { published: value === true })
        : await api.patch<unknown>(E.adminProjectStatus(id), { status: value });
      if (!response.ok) throw apiError(response);
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      setMessage(variables.action === "publish" ? (variables.value ? "Project published." : "Project unpublished.") : variables.value === "ARCHIVED" ? "Project archived. Enquiries and the project record remain preserved." : "Project restored as a draft.");
    },
    onError: (error) => setMessage(errorText(error)),
  });

  const saveMutation = useMutation({
    mutationFn: async ({ project, mode }: { project: FormProject; mode: SaveMode }): Promise<SaveResult> => {
      const payload = toPayload(project, taxonomyQuery.data?.domains ?? []);
      const response = project.id !== undefined
        ? await api.put<Project>(E.adminProject(String(project.id)), payload)
        : await api.post<Project>(E.adminProjects, payload);
      if (!response.ok) throw apiError(response);

      const saved = response.data?.id !== undefined
        ? response.data
        : project.id !== undefined
          ? { ...payload, id: project.id } as Project
          : null;
      if (!saved) return { saved: null, lifecycleError: "The server accepted the request but did not return a project id. Refresh the list to verify before retrying." };

      if (mode === "publish") {
        const publish = await api.patch<unknown>(E.adminProjectPublish(String(saved.id)), { published: true });
        if (!publish.ok) return { saved, lifecycleError: publish.error };
      }
      return { saved, lifecycleError: undefined };
    },
    onSuccess: (result, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "projects"] });
      setPreview(null);
      if (!result.saved) {
        setMessage(result.lifecycleError ?? "The server response did not include the saved project.");
        return;
      }
      if (result.lifecycleError) {
        setForm({ ...variables.project, id: result.saved.id });
        setMessage(`Project details were saved, but publishing did not complete: ${result.lifecycleError}`);
        return;
      }
      setForm(null);
      setSavedSnapshot(null);
      setMessage(variables.mode === "publish" ? "Project saved and published." : "Project saved as a draft.");
    },
    onError: (error) => setMessage(errorText(error)),
  });

  const projects = projectsQuery.data?.items ?? [];
  const pageCount = projectsQuery.data ? Math.max(1, Math.ceil(projectsQuery.data.total / projectsQuery.data.pageSize)) : 1;
  const candidateProjects = relatedQuery.data?.items.filter((project) => String(project.id) !== String(form?.id)) ?? [];
  const knownProjects = [...projects, ...(relatedQuery.data?.items ?? [])];

  function newProject() {
    if (form && isDirty && !window.confirm("Discard unsaved project changes?")) return;
    setMessage(null);
    setPreview(null);
    const next = emptyForm();
    setForm(next);
    setSavedSnapshot(null);
    setSlugManual(false);
    setRelatedInput("");
    setRelatedSearch("");
  }

  async function openExisting(project: Project, duplicate = false) {
    if (form && isDirty && !window.confirm("Discard unsaved project changes?")) return;
    setMessage(null);
    setPreview(null);
    setEditorLoading(true);
    const response = await api.get<Project>(E.adminProject(String(project.id)), { timeoutMs: 12000 });
    setEditorLoading(false);
    if (!response.ok) {
      setMessage(errorText(apiError(response)));
      return;
    }
    const full = response.data;
    if (!duplicate) {
      const next = formFromProject(full);
      setForm(next);
      setSavedSnapshot(JSON.stringify(next));
      setSlugManual(true);
      return;
    }
    const copy = formFromProject(full);
    setForm({ ...copy, id: undefined, title: `${copy.title} (copy)`, slug: slugify(`${copy.title}-copy`), featured: false });
    setSavedSnapshot(null);
    setSlugManual(false);
    setRelatedInput("");
    setRelatedSearch("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const mode: SaveMode = submitter?.value === "publish" ? "publish" : "draft";
    setMessage(null);
    saveMutation.mutate({ project: form, mode });
  }

  function showFormPreview() {
    if (!form) return;
    try {
      const payload = toPayload(form, taxonomyQuery.data?.domains ?? []);
      setPreview({ ...payload, id: form.id ?? "preview" });
      setMessage(null);
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  function changeForm<K extends keyof FormProject>(key: K, value: FormProject[K]) {
    setForm((current) => current ? { ...current, [key]: value } : current);
  }

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function archive(project: Project) {
    if (typeof window !== "undefined" && !window.confirm(`Remove “${project.title}” from the website? It disappears from the public catalogue. The record and student enquiries are kept, and you can restore it later with “Restore draft”.`)) return;
    statusMutation.mutate({ id: String(project.id), action: "status", value: "ARCHIVED" });
  }

  const fieldClass = "field !min-h-11";
  const textClass = "field min-h-28";
  const previewStatus = preview ? projectStatus(preview) : null;

  return (
    <section>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Website projects</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-soft">The projects students see on the website. A new project stays hidden until you press “Make visible on website”. Changes appear on the website within a minute.</p>
        </div>
        <button className="btn btn-primary !min-h-12" onClick={newProject}>Add new project</button>
      </header>

      {message && <p role="status" aria-live="polite" className="mt-5 rounded-xl border hairline bg-white p-4 text-sm">{message}</p>}

      <div className="mt-6 rounded-2xl border hairline bg-white p-4">
        <form onSubmit={applyFilter} role="search" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(14rem,1.4fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto] xl:items-end">
          <Field label="Search projects"><input className={fieldClass} value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Title, slug, technology…" aria-label="Search projects" /></Field>
          <Field label="Publication status"><select className={fieldClass} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="UNPUBLISHED">Unpublished</option><option value="ARCHIVED">Archived</option></select></Field>
          <Field label="Domain / category"><select className={fieldClass} value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}><option value="">All domains</option>{(taxonomyQuery.data?.domains ?? []).map((domain) => <option key={domain.slug} value={domain.slug}>{domain.name}</option>)}</select></Field>
          <Field label="Sort by"><select className={fieldClass} value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="updated">Recently updated</option><option value="newest">Newest</option><option value="title">Title A–Z</option><option value="featured">Featured first</option></select></Field>
          <button className="btn btn-dark !min-h-11">Search</button>
        </form>
        <p className="mt-3 text-xs text-slate-soft">Search, status, domain, sort and pagination are sent to Spring so the browser does not load the full catalogue.</p>
      </div>

      {editorLoading && <p className="mt-5 rounded-xl bg-white p-5 text-slate-soft">Loading project details…</p>}
      {form && (
        <section className="mt-6 rounded-2xl border hairline bg-white p-4 md:p-6" aria-labelledby="project-editor-title">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div><p className="eyebrow">{form.id === undefined ? "New record" : "Edit record"}</p><h2 id="project-editor-title" className="mt-1 text-2xl">{form.id === undefined ? "Create project" : `Edit ${form.title}`}</h2></div>
            <button type="button" className="btn btn-ghost !min-h-10" onClick={() => {
              if (isDirty && !window.confirm("Discard unsaved project changes?")) return;
              setForm(null); setPreview(null); setSavedSnapshot(null);
            }}>Close editor</button>
          </div>

          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
            <form onSubmit={submit} className="space-y-7">
              <fieldset className="grid gap-4 rounded-xl border hairline p-4 md:grid-cols-2">
                <legend className="px-2 font-semibold">Basic information</legend>
                <div className="md:col-span-2"><Field label="Project title"><input required maxLength={160} className={fieldClass} value={form.title} onChange={(event) => {
                  const title = event.target.value;
                  setForm((current) => current ? { ...current, title, slug: slugManual ? current.slug : slugify(title) } : current);
                }} /></Field></div>
                <div className="md:col-span-2"><Field label="URL slug" hint="Unique slugs are enforced by the backend. Existing public links should be preserved or redirected by Spring."><div className="flex gap-2"><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className={fieldClass} value={form.slug} onChange={(event) => { setSlugManual(true); changeForm("slug", slugify(event.target.value)); }} /><button type="button" className="btn btn-ghost !min-h-11 !px-3" onClick={() => { setSlugManual(false); changeForm("slug", slugify(form.title)); }}>Generate</button></div></Field></div>
                <div className="md:col-span-2"><Field label="Short description"><textarea maxLength={320} rows={3} className={textClass} value={form.abstract} onChange={(event) => changeForm("abstract", event.target.value)} /></Field></div>
                <div className="md:col-span-2"><Field label="Detailed overview"><textarea rows={6} className={textClass} value={form.description} onChange={(event) => changeForm("description", event.target.value)} /></Field></div>
              </fieldset>

              <fieldset className="grid gap-4 rounded-xl border hairline p-4 md:grid-cols-2">
                <legend className="px-2 font-semibold">Classification</legend>
                <Field label="Engineering domain / category"><input list="project-domain-options" className={fieldClass} value={form.category} onChange={(event) => changeForm("category", event.target.value)} /><datalist id="project-domain-options">{(taxonomyQuery.data?.domains ?? []).map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
                <Field label="Branch"><input list="project-branch-options" className={fieldClass} value={form.branch} onChange={(event) => changeForm("branch", event.target.value)} /><datalist id="project-branch-options">{(taxonomyQuery.data?.branches ?? []).map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
                <Field label="Subcategory"><input className={fieldClass} value={form.subcategory} onChange={(event) => changeForm("subcategory", event.target.value)} /></Field>
                <Field label="Project type"><input list="project-type-options" className={fieldClass} value={form.projectType} onChange={(event) => changeForm("projectType", event.target.value)} /><datalist id="project-type-options">{(taxonomyQuery.data?.types ?? []).map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
                <Field label="Hardware / software"><select className={fieldClass} value={form.hardwareSoftware} onChange={(event) => changeForm("hardwareSoftware", event.target.value)}><option value="">Not specified</option><option value="HARDWARE">Hardware</option><option value="SOFTWARE">Software</option><option value="HARDWARE_AND_SOFTWARE">Hardware and software</option></select></Field>
                <Field label="Difficulty" hint="Optional; use only when defined by your team"><select className={fieldClass} value={form.difficulty} onChange={(event) => changeForm("difficulty", event.target.value)}><option value="">Not specified</option><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></Field>
                <div className="md:col-span-2"><Field label="Technologies" hint="Separate multiple values with commas. Suggestions come from the current technology catalogue."><input list="project-technology-options" className={fieldClass} value={form.technologies} onChange={(event) => changeForm("technologies", event.target.value)} placeholder="ESP32, MQTT, Python" /><datalist id="project-technology-options">{(taxonomyQuery.data?.technologies ?? []).map((item) => <option key={item} value={item} />)}</datalist></Field></div>
                <div className="md:col-span-2"><Field label="Programming languages" hint="Separate multiple values with commas"><input className={fieldClass} value={form.programmingLanguages} onChange={(event) => changeForm("programmingLanguages", event.target.value)} placeholder="Python, JavaScript" /></Field></div>
                <div className="md:col-span-2"><Field label="Tags" hint="Separate with commas. Use only meaningful, verified tags."><input className={fieldClass} value={form.tags} onChange={(event) => changeForm("tags", event.target.value)} /></Field></div>
              </fieldset>

              <fieldset className="grid gap-4 rounded-xl border hairline p-4 md:grid-cols-2">
                <legend className="px-2 font-semibold">Technical information</legend>
                <div className="md:col-span-2"><Field label="Problem statement"><textarea rows={3} className={textClass} value={form.problemStatement} onChange={(event) => changeForm("problemStatement", event.target.value)} /></Field></div>
                <div className="md:col-span-2"><Field label="Proposed solution"><textarea rows={3} className={textClass} value={form.proposedSolution} onChange={(event) => changeForm("proposedSolution", event.target.value)} /></Field></div>
                <Field label="Objectives" hint="One item per line"><textarea rows={4} className={textClass} value={form.objectives} onChange={(event) => changeForm("objectives", event.target.value)} /></Field>
                <Field label="Applications" hint="Only add applications verified for this project"><textarea rows={4} className={textClass} value={form.applications} onChange={(event) => changeForm("applications", event.target.value)} /></Field>
                <Field label="Components" hint="One verified component per line"><textarea rows={4} className={textClass} value={form.components} onChange={(event) => changeForm("components", event.target.value)} /></Field>
                <Field label="Tools" hint="One verified tool per line"><textarea rows={4} className={textClass} value={form.tools} onChange={(event) => changeForm("tools", event.target.value)} /></Field>
                <div className="md:col-span-2"><Field label="System architecture"><textarea rows={4} className={textClass} value={form.systemArchitecture} onChange={(event) => changeForm("systemArchitecture", event.target.value)} /></Field></div>
                <div className="md:col-span-2"><Field label="Working principle"><textarea rows={4} className={textClass} value={form.workingPrinciple} onChange={(event) => changeForm("workingPrinciple", event.target.value)} /></Field></div>
                <Field label="Expected learning outcomes" hint="One verified outcome per line"><textarea rows={4} className={textClass} value={form.learningOutcomes} onChange={(event) => changeForm("learningOutcomes", event.target.value)} /></Field>
                <Field label="Features" hint="One item per line"><textarea rows={4} className={textClass} value={form.features} onChange={(event) => changeForm("features", event.target.value)} /></Field>
                <Field label="Modules" hint="One item per line"><textarea rows={4} className={textClass} value={form.modules} onChange={(event) => changeForm("modules", event.target.value)} /></Field>
                <Field label="Hardware requirements" hint="Optional; do not infer missing components"><textarea rows={4} className={textClass} value={form.hardware} onChange={(event) => changeForm("hardware", event.target.value)} /></Field>
                <Field label="Software requirements" hint="Optional; do not infer missing tools"><textarea rows={4} className={textClass} value={form.software} onChange={(event) => changeForm("software", event.target.value)} /></Field>
              </fieldset>

              <fieldset className="grid gap-4 rounded-xl border hairline p-4 md:grid-cols-2">
                <legend className="px-2 font-semibold">Media and documentation</legend>
                <div className="md:col-span-2"><Field label="Main picture" hint="Shown on the project card and at the top of the project page. Choose from Images or upload a new one."><MediaPicker value={form.thumbnailUrl} folder="Projects" onChange={(url, alt) => { changeForm("thumbnailUrl", url); if (alt && !form.thumbnailAlt) changeForm("thumbnailAlt", alt); }} /></Field></div>
                <div className="md:col-span-2"><Field label="Main image alternative text"><input className={fieldClass} value={form.thumbnailAlt} onChange={(event) => changeForm("thumbnailAlt", event.target.value)} /></Field></div>
                <div className="md:col-span-2"><div className="mb-2"><MediaPicker label="Add picture to gallery" folder="Projects" onChange={(url, alt) => { if (url) changeForm("gallery", [form.gallery.trim(), `${url} | ${alt ?? ""} | `].filter(Boolean).join("\n")); }} /></div><Field label="Gallery pictures" hint="One per line: picture address | description | optional caption. Line order is the display order."><textarea rows={4} className={textClass} value={form.gallery} onChange={(event) => changeForm("gallery", event.target.value)} placeholder="https://…/diagram.png | System block diagram | System architecture" /></Field></div>
                <Field label="Video URL"><input type="url" className={fieldClass} value={form.videoUrl} onChange={(event) => changeForm("videoUrl", event.target.value)} /></Field>
                <Field label="Live demo link (optional)" hint="Shown as a “Live demo” button. Must start with https://"><input type="url" pattern="https://.*" className={fieldClass} value={form.demoUrl} onChange={(event) => changeForm("demoUrl", event.target.value)} placeholder="https://…" /></Field>
                <Field label="GitHub link (optional)" hint="Shown as a “Source on GitHub” button"><input type="url" pattern="https://(www\.)?github\.com/.*" className={fieldClass} value={form.githubUrl} onChange={(event) => changeForm("githubUrl", event.target.value)} placeholder="https://github.com/…" /></Field>
                <Field label="3D model URL"><input type="url" className={fieldClass} value={form.modelUrl} onChange={(event) => changeForm("modelUrl", event.target.value)} /></Field>
                <div className="md:col-span-2"><Field label="Project documents" hint="One per line: document label | public document URL. Private uploads are not available here."><textarea rows={3} className={textClass} value={form.documentation} onChange={(event) => changeForm("documentation", event.target.value)} placeholder="Circuit diagram | https://…/circuit.pdf" /></Field></div>
              </fieldset>

              <fieldset className="space-y-4 rounded-xl border hairline p-4">
                <legend className="px-2 font-semibold">Related projects</legend>
                <div className="flex gap-2" role="search"><input className={`${fieldClass} min-w-0 flex-1`} value={relatedInput} onChange={(event) => setRelatedInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setRelatedSearch(relatedInput.trim()); } }} placeholder="Search project titles" aria-label="Find related projects" /><button type="button" className="btn btn-ghost !min-h-11" onClick={() => setRelatedSearch(relatedInput.trim())}>Find</button></div>
                {candidateProjects.length > 0 && <ul className="space-y-2">{candidateProjects.map((project) => <li key={project.id} className="flex items-center justify-between gap-3 rounded-lg bg-paper p-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{project.title}</span><span className="font-mono text-xs text-slate-soft">{project.slug}</span></span><button type="button" className="btn btn-ghost !min-h-9 !px-3 text-xs" disabled={form.relatedProjectIds.includes(String(project.id))} onClick={() => changeForm("relatedProjectIds", [...form.relatedProjectIds, String(project.id)])}>{form.relatedProjectIds.includes(String(project.id)) ? "Added" : "Add"}</button></li>)}</ul>}
                {form.relatedProjectIds.length > 0 && <ul className="flex flex-wrap gap-2">{form.relatedProjectIds.map((id) => { const known = knownProjects.find((project) => String(project.id) === id); return <li key={id} className="flex items-center gap-2 rounded-full border hairline px-3 py-1.5 text-xs"><span>{known?.title ?? `Project ${id}`}</span><button type="button" aria-label={`Remove related project ${known?.title ?? id}`} onClick={() => changeForm("relatedProjectIds", form.relatedProjectIds.filter((value) => value !== id))}>×</button></li>; })}</ul>}
                <p className="text-xs text-slate-soft">The server validates project relationships. Search is paginated; this editor does not download the whole catalogue.</p>
              </fieldset>

              <fieldset className="grid gap-4 rounded-xl border hairline p-4 md:grid-cols-2">
                <legend className="px-2 font-semibold">Publishing and search metadata</legend>
                <div className="md:col-span-2"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-cobalt" checked={form.featured} onChange={(event) => changeForm("featured", event.target.checked)} /><span className="text-sm">Feature this project on relevant public sections</span></label></div>
                <Field label="SEO title"><input maxLength={70} className={fieldClass} value={form.seoTitle} onChange={(event) => changeForm("seoTitle", event.target.value)} /></Field>
                <Field label="Canonical URL" hint="Optional. Leave blank to use the project route."><input type="url" className={fieldClass} value={form.canonicalUrl} onChange={(event) => changeForm("canonicalUrl", event.target.value)} placeholder="https://…" /></Field>
                <div className="md:col-span-2"><Field label="Meta description"><textarea maxLength={180} rows={3} className={textClass} value={form.metaDescription} onChange={(event) => changeForm("metaDescription", event.target.value)} /></Field></div>
                <p className="md:col-span-2 text-xs text-slate-soft">Publication date and last-updated time are server-managed. Saving never marks a record published; “Save and publish” runs the separate backend publish action.</p>
              </fieldset>

              {saveMutation.isError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{errorText(saveMutation.error)}</p>}
              <div className="flex flex-wrap gap-2 border-t hairline pt-5">
                <button type="button" className="btn btn-ghost" onClick={showFormPreview}>Preview current fields</button>
                <button type="submit" name="mode" value="draft" className="btn btn-ghost" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving…" : "Save draft"}</button>
                <button type="submit" name="mode" value="publish" className="btn btn-primary" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving…" : "Save and publish"}</button>
              </div>
            </form>

            <aside className="min-w-0">
              <div className="rounded-xl border hairline bg-paper p-4 xl:sticky xl:top-5">
                <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Editorial preview</p><h3 className="mt-1 text-lg">{preview?.title ?? form.title ?? "Project title"}</h3></div>{preview && <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={() => setPreview(null)}>Clear</button>}</div>
                {!preview ? <p className="mt-3 text-sm text-slate-soft">Preview appears here when you select “Preview current fields”. Nothing is published by previewing.</p> : <div className="mt-4 space-y-4">
                  {previewStatus && <StatusBadge status={previewStatus} />}
                  {preview.thumbnailUrl && <Photo src={preview.thumbnailUrl} alt={preview.thumbnailAlt || `${preview.title} project image`} ratio="aspect-[16/9]" className="rounded-xl" />}
                  <p className="text-sm text-slate-soft">{[preview.category, preview.branch, preview.projectType].filter(Boolean).join(" · ") || "No classification supplied"}</p>
                  {preview.abstract && <p className="text-base leading-relaxed">{preview.abstract}</p>}
                  {preview.description && <div><h4 className="font-semibold">Overview</h4><p className="mt-1 whitespace-pre-line text-sm text-slate-soft">{preview.description}</p></div>}
                  {!!preview.technologies?.length && <div><h4 className="font-semibold">Technologies</h4><ul className="mt-2 flex flex-wrap gap-2">{preview.technologies.map((technology) => <li key={technology} className="rounded-full bg-white px-3 py-1 text-xs">{technology}</li>)}</ul></div>}
                  <p className="border-t hairline pt-3 text-xs text-slate-soft">Preview uses the current record fields only. Missing specifications stay hidden.</p>
                </div>}
              </div>
            </aside>
          </div>
        </section>
      )}

      <div className="mt-6 overflow-hidden rounded-2xl border hairline bg-white">
        {projectsQuery.isLoading && <p className="p-6 text-slate-soft">Loading projects…</p>}
        {projectsQuery.error && <p role="alert" className="p-6 text-sm">{errorText(projectsQuery.error)} <span className="text-slate-soft">Expected list endpoint: <code>{E.adminProjects}</code>.</span></p>}
        {projectsQuery.data && projects.length === 0 && <p className="p-6 text-slate-soft">No projects match these filters.</p>}
        {projects.length > 0 && <div className="overflow-x-auto"><table className="rtable w-full text-left text-sm"><thead><tr className="border-b hairline">{["Image", "Project", "Domain", "Technologies", "Status", "Featured", "Updated", "Actions"].map((label) => <th key={label} className="px-3 py-3 font-medium text-slate-soft">{label}</th>)}</tr></thead><tbody>
          {projects.map((project) => {
            const status = projectStatus(project);
            return <tr key={String(project.id)} className="border-b hairline last:border-0 align-top">
              <td data-label="Image" className="px-3 py-3"><div className="w-16"><Photo src={project.thumbnailUrl} alt={project.thumbnailAlt || `${project.title} thumbnail`} ratio="aspect-square" className="rounded-lg" sizes="64px" /></div></td>
              <td data-label="Project" className="px-3 py-3"><span className="block font-medium">{project.title}</span><span className="font-mono text-xs text-slate-soft">/{project.slug}</span></td>
              <td data-label="Domain" className="px-3 py-3">{project.category || "—"}</td>
              <td data-label="Technologies" className="px-3 py-3">{project.technologies?.join(", ") || "—"}</td>
              <td data-label="Status" className="px-3 py-3"><StatusBadge status={status} /></td>
              <td data-label="Featured" className="px-3 py-3">{project.featured ? "Yes" : "No"}</td>
              <td data-label="Updated" className="px-3 py-3">{updatedLabel(project.updatedAt)}</td>
              <td data-label="Actions" className="px-3 py-3"><div className="flex min-w-[12rem] flex-wrap gap-1.5">
                <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={() => setPreview(project)}>Preview</button>
                <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={() => void openExisting(project)}>Edit</button>
                <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={() => void openExisting(project, true)}>Duplicate</button>
                {status !== "ARCHIVED" && <button className="btn btn-ghost !min-h-9 !px-3 text-xs" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: String(project.id), action: "publish", value: status !== "PUBLISHED" })}>{status === "PUBLISHED" ? "Hide from website" : "Make visible on website"}</button>}
                {status === "ARCHIVED" ? <button className="btn btn-ghost !min-h-9 !px-3 text-xs" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: String(project.id), action: "status", value: "DRAFT" })}>Restore draft</button> : <button className="btn btn-ghost !min-h-9 !px-3 text-xs" disabled={statusMutation.isPending} onClick={() => archive(project)}>Remove project</button>}
                {status === "PUBLISHED" && <Link className="btn btn-ghost !min-h-9 !px-3 text-xs" href={`/projects/${project.slug}`} target="_blank">Open public page</Link>}
              </div></td>
            </tr>;
          })}
        </tbody></table></div>}
      </div>

      {projectsQuery.data && pageCount > 1 && <div className="mt-4 flex items-center justify-between gap-4 text-sm"><button className="btn btn-ghost !min-h-10" disabled={page <= 1 || projectsQuery.isFetching} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {pageCount} · {projectsQuery.data.total} records</span><button className="btn btn-ghost !min-h-10" disabled={page >= pageCount || projectsQuery.isFetching} onClick={() => setPage((current) => current + 1)}>Next</button></div>}
    </section>
  );
}
