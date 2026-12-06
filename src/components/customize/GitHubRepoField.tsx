"use client";
import { useId, useState } from "react";
import { AlertTriangle, CheckCircle2, GitBranch, Loader2, Lock, SearchCode } from "lucide-react";
import { api } from "@/lib/api/client";
import { githubRepoError, type RepoInspection } from "@/lib/customize";

/**
 * Optional GitHub repository for Customize My Project.
 * "Check repository" asks our server (POST /github/inspect), which reads only public information from the GitHub API;
 * the result says exactly what was read. Checking is optional: the address is submitted either way.
 * Private repositories are never accessed, and no token is ever asked for here.
 */
export default function GitHubRepoField({ value, onChange, error, inspection, onInspection }: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  inspection: RepoInspection | null;
  onInspection: (r: RepoInspection | null) => void;
}) {
  const id = useId();
  const [checking, setChecking] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const shown = error ?? localError;

  async function check() {
    const problem = githubRepoError(value);
    setLocalError(problem ?? (value.trim() ? null : "Enter a repository address first."));
    if (problem || !value.trim()) return;
    setChecking(true); onInspection(null);
    const r = await api.post<RepoInspection>("/github/inspect", { url: value.trim() }, { timeoutMs: 45_000 });
    setChecking(false);
    if (r.ok) return onInspection(r.data);
    const fromServer = (r.body as { inspection?: RepoInspection } | undefined)?.inspection;
    if (fromServer) { setLocalError(fromServer.message); return; }
    onInspection({ status: "UNAVAILABLE", message: r.status === 429 ? "Too many repository checks from this network. You can still submit the address." : r.status === 0 || r.status >= 500 ? "Our server could not check the repository right now. You can still submit the address." : r.error });
  }

  return (
    <div className="min-w-0">
      <label htmlFor={`${id}-url`} className="label">GitHub repository <span className="font-normal text-muted">(optional)</span></label>
      <p id={`${id}-hint`} className="mb-2 text-sm text-ink-2">Already started? Paste the public repository address and tell us below what to change.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <GitBranch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input id={`${id}-url`} type="url" inputMode="url" autoComplete="url" spellCheck={false} placeholder="https://github.com/your-name/your-project"
            className="field !pl-10" value={value} aria-invalid={shown ? true : undefined} aria-describedby={`${id}-hint${shown ? ` ${id}-err` : ""}`}
            onChange={(e) => { onChange(e.target.value); setLocalError(null); if (inspection) onInspection(null); }}
            onBlur={() => setLocalError(githubRepoError(value))} />
        </div>
        <button type="button" className="btn btn-ghost shrink-0" onClick={check} disabled={checking || !value.trim()}>
          {checking ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <SearchCode size={17} aria-hidden />} {checking ? "Checking…" : "Check repository"}
        </button>
      </div>
      {shown && <p id={`${id}-err`} role="alert" className="err">{shown}</p>}
      <div aria-live="polite">{inspection && <InspectionResult r={inspection} />}</div>
    </div>
  );
}

function InspectionResult({ r }: { r: RepoInspection }) {
  const ok = r.status === "PUBLIC_RETRIEVED";
  const Icon = ok ? CheckCircle2 : r.status === "PRIVATE_REQUIRES_AUTHORIZATION" || r.status === "NOT_FOUND_OR_PRIVATE" ? Lock : AlertTriangle;
  const label = { PUBLIC_RETRIEVED: "Repository validated · public information retrieved", NOT_FOUND_OR_PRIVATE: "Repository inaccessible", PRIVATE_REQUIRES_AUTHORIZATION: "Private repository · requires authorised access", RATE_LIMITED: "GitHub limit reached", UNAVAILABLE: "Could not check right now", INVALID_URL: "Not a repository address" }[r.status];
  return (
    <div className={`mt-3 rounded-2xl border p-4 text-sm ${ok ? "border-moss/30 bg-moss/5" : "border-line bg-paper"}`} data-testid="repo-inspection">
      <p className="flex items-center gap-2 font-semibold"><Icon size={18} className={ok ? "text-moss" : "text-ember-ink"} aria-hidden />{label}</p>
      <p className="mt-1 text-ink-2">{r.message}</p>
      {ok && r.repository && (
        <div className="mt-3 grid gap-3">
          <p><a href={r.repository.url} target="_blank" rel="noopener noreferrer" className="link font-semibold">{r.repository.fullName}</a>{r.repository.description ? <> — {r.repository.description}</> : <span className="text-muted"> (no description)</span>}</p>
          {!!r.languages?.length && <p><span className="font-semibold">Languages:</span> {r.languages.map((l) => `${l.name} ${l.percent}%`).join(" · ")}</p>}
          {!!r.technologies?.length && (
            <div><p className="font-semibold">Detected technologies</p><ul className="mt-1 flex flex-wrap gap-1.5">{r.technologies.map((t) => <li key={t} className="rounded-full bg-card px-2.5 py-0.5 ring-1 ring-line">{t}</li>)}</ul></div>
          )}
          {r.structure && <p><span className="font-semibold">Structure:</span> {r.structure.fileCount} files in {r.structure.folderCount} folders{r.structure.truncated ? " (partial list: very large repository)" : ""}. Top level: {r.structure.topLevel.slice(0, 12).join(", ")}{r.structure.topLevel.length > 12 ? "…" : ""}</p>}
          <div>
            <p className="font-semibold">Existing features (from the README)</p>
            {r.features?.length ? <ul className="mt-1 list-disc space-y-0.5 pl-5">{r.features.map((f) => <li key={f}>{f}</li>)}</ul> : <p className="text-ink-2">The README does not list features; we will confirm them by reading the code with you.</p>}
          </div>
          {!!r.suggestions?.length && (
            <div><p className="font-semibold">Possible improvements</p>
              <ul className="mt-1 space-y-1">{r.suggestions.map((s) => <li key={s.text}><span>{s.text}</span> <span className="text-muted">— {s.basis}</span></li>)}</ul></div>
          )}
          <p className="text-xs text-muted">Read: {r.inspected?.join(", ")}.{r.notes?.length ? ` Not available: ${r.notes.join(" ")}` : ""} No code was run, and nothing else in the repository was opened.</p>
        </div>
      )}
    </div>
  );
}
