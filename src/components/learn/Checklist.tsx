"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Item = { id: string; title: string; tasks: string[]; guide?: string };
const STAGES: Item[] = [
  { id: "topic", title: "Topic selection", tasks: ["Shortlist 3–5 topics", "Compare their stacks and hardware", "Agree the topic with your guide"], guide: "choose-a-final-year-project" },
  { id: "abstract", title: "Abstract approval", tasks: ["Write a 150–300 word abstract", "Get it approved"], guide: "write-a-project-abstract" },
  { id: "requirements", title: "Requirements gathering", tasks: ["List users and features", "List hardware and software requirements", "Prepare the synopsis"], guide: "prepare-a-synopsis" },
  { id: "design", title: "Architecture design", tasks: ["Draw the block / architecture diagram", "Draw UML and DFD diagrams"], guide: "create-uml-diagrams" },
  { id: "setup", title: "Environment setup", tasks: ["Install tools and dependencies", "Run the project on your own laptop", "Create a Git repository"], guide: "set-up-your-environment" },
  { id: "dev", title: "Development", tasks: ["Build the core feature first", "Add remaining modules", "Commit working changes regularly"], guide: "understand-source-code" },
  { id: "db", title: "Database implementation", tasks: ["Design tables / collections", "Draw the ER diagram", "Connect the app to the database"], guide: "design-a-database" },
  { id: "test", title: "Testing", tasks: ["Write test cases", "Record results and fix failures"] },
  { id: "docs", title: "Documentation", tasks: ["Write the report chapters", "Add screenshots of your running system", "Format to the university template"], guide: "prepare-a-project-report" },
  { id: "ppt", title: "PPT preparation", tasks: ["Build a 12–15 slide deck", "Rehearse the talk"], guide: "prepare-project-ppt" },
  { id: "demo", title: "Demonstration", tasks: ["Run the full demo twice", "Prepare an offline backup video"], guide: "project-demonstration" },
  { id: "viva", title: "Viva preparation", tasks: ["Answer the common viva questions aloud", "Know your own contribution and limitations"], guide: "viva-preparation" },
];
const KEY = "tps:checklist:v1";

/** Preparation checklist. Progress is stored only in this browser. */
export default function Checklist() {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { /* storage unavailable */ }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* ignore */ } }, [done, loaded]);

  const all = STAGES.flatMap((s) => s.tasks.map((_, i) => `${s.id}:${i}`));
  const count = all.filter((k) => done[k]).length;
  const pct = Math.round((count / all.length) * 100);
  const nextStage = STAGES.find((s) => s.tasks.some((_, i) => !done[`${s.id}:${i}`]));

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
      <ol className="space-y-4">
        {STAGES.map((s, si) => {
          const stageDone = s.tasks.every((_, i) => done[`${s.id}:${i}`]);
          return (
            <li key={s.id} className={`rounded-2xl border p-5 transition-colors ${stageDone ? "border-emerald/40 bg-emerald-soft/60" : "border-line bg-card"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold"><span className="t-meta mr-3 text-plum">{String(si + 1).padStart(2, "0")}</span>{s.title}{stageDone && <span className="sr-only"> (complete)</span>}</h2>
                {s.guide && <Link href={`/learn/${s.guide}`} className="link text-sm">Guide →</Link>}
              </div>
              <ul className="mt-3 space-y-1">
                {s.tasks.map((t, i) => {
                  const k = `${s.id}:${i}`;
                  return (
                    <li key={k}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-paper">
                        <input type="checkbox" checked={!!done[k]} onChange={() => setDone((d) => ({ ...d, [k]: !d[k] }))} className="h-5 w-5 shrink-0 accent-[#702b70]" />
                        <span className={done[k] ? "text-muted line-through" : ""}>{t}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      <aside>
        <div className="sheet sticky top-[calc(var(--header-h)+1.5rem)] p-6">
          <p className="t-meta text-muted">Your progress</p>
          <p className="mt-1 font-display text-5xl font-bold" aria-live="polite">{pct}%</p>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-label="Checklist progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-plum transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-3 text-sm text-ink-2">{count} of {all.length} tasks done.</p>
          {nextStage && <p className="mt-4 rounded-xl bg-saffron-soft p-3 text-sm">Up next: <strong>{nextStage.title}</strong></p>}
          <p className="mt-4 text-xs text-muted">Saved in this browser only — nothing is sent to our servers.</p>
          {count > 0 && <button type="button" className="link mt-3 text-sm" onClick={() => { if (confirm("Clear all checklist progress?")) setDone({}); }}>Reset progress</button>}
        </div>
      </aside>
    </div>
  );
}
