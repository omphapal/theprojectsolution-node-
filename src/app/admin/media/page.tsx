"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw, Trash2, Upload } from "lucide-react";
import { api, qs, uploadForm } from "@/lib/api/client";
import { kb, uploadImage, type MediaItem, type MediaPage } from "@/components/admin/MediaPicker";
import { Confirm, Empty, Help, PageHead, Problem, Toast, unwrap, useFlash, when } from "@/components/admin/ui";

type Usage = { kind: string; name: string; id: number };

/** The picture library for the public website. Student request files are private and are not shown here. */
export default function MediaPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("");
  const [uploadFolder, setUploadFolder] = useState("General");
  const [progress, setProgress] = useState<string | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [toast, setToast] = useState<string | null>(null); const [tone, setTone] = useState<"ok" | "error">("ok"); const flash = useFlash();
  const say = (m: string, t: "ok" | "error" = "ok") => { setTone(t); flash(setToast, m); };
  const list = useQuery({ queryKey: ["admin", "media", "page", q, folder], queryFn: () => unwrap(api.get<MediaPage>("/admin/media" + qs({ q, folder, pageSize: 100 }))) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "media"] });

  async function uploadMany(files: FileList) {
    let done = 0;
    for (const f of Array.from(files)) {
      setProgress(`Uploading ${f.name} (${done + 1} of ${files.length})…`);
      try {
        const m = await uploadImage(f, uploadFolder.trim() || "General");
        done++;
        say(m.duplicate ? `${f.name} is already in the library; the existing copy is used.` : m.optimised && m.originalBytes ? `${f.name} uploaded and made smaller (${kb(m.originalBytes)} → ${kb(m.sizeBytes)}).` : `${f.name} uploaded.`);
      } catch (e) { say(`${f.name}: ${(e as Error).message}`, "error"); }
    }
    setProgress(null); refresh();
  }

  return (
    <section>
      <PageHead title="Images" lead="Upload pictures once and use them for projects, banners and promotions." />
      <div className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4">
        <label className="text-sm"><span className="mb-1 block text-muted">Put new pictures in folder</span><input className="field" list="media-folders" value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} maxLength={60} /></label>
        <datalist id="media-folders">{list.data?.folders.map((f) => <option key={f.folder} value={f.folder} />)}</datalist>
        <label className="btn btn-dark !min-h-12 cursor-pointer px-6"><Upload size={18} aria-hidden /> Upload pictures<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { if (e.target.files?.length) uploadMany(e.target.files); e.target.value = ""; }} /></label>
        {progress && <p className="text-sm" role="status">{progress}</p>}
      </div>
      <Help>JPG, PNG or WebP, up to 8 MB each. Pictures wider than 2000 pixels are resized automatically so pages stay fast. Uploading the same picture twice reuses the first copy.</Help>

      <div className="mt-5 flex flex-wrap gap-3">
        <input className="field max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or description" aria-label="Search images" />
        <select className="field max-w-xs" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder"><option value="">All folders</option>{list.data?.folders.map((f) => <option key={f.folder} value={f.folder}>{f.folder} ({f.count})</option>)}</select>
      </div>
      {list.isError && <Problem error={list.error} what="load the image library" />}
      {list.isLoading && <p className="mt-6 text-muted">Loading…</p>}
      {list.data && list.data.items.length === 0 && <div className="mt-4"><Empty title={q || folder ? "No pictures match" : "No pictures yet"}>Use “Upload pictures” to add the first ones.</Empty></div>}
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {list.data?.items.map((m) => (
          <li key={m.id}><button type="button" onClick={() => setSelected(m)} className="block w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm hover:ring-2 hover:ring-violet-ink">
            {/* eslint-disable-next-line @next/next/no-img-element -- library images are served by the API */}
            <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="aspect-[4/3] w-full bg-paper-2 object-cover" />
            <span className="block px-3 py-2"><span className="block truncate text-sm font-medium">{m.name}</span><span className="block text-xs text-muted">{m.format} · {kb(m.sizeBytes)}{m.width ? ` · ${m.width}×${m.height}` : ""}</span></span>
          </button></li>
        ))}
      </ul>
      {selected && <Details m={selected} onClose={() => setSelected(null)} onChanged={(msg, t) => { refresh(); say(msg, t); }} />}
      <Toast message={toast} tone={tone} />
    </section>
  );
}

function Details({ m, onClose, onChanged }: { m: MediaItem; onClose: () => void; onChanged: (msg: string, tone?: "ok" | "error") => void }) {
  const [name, setName] = useState(m.name);
  const [alt, setAlt] = useState(m.alt ?? "");
  const [folder, setFolder] = useState(m.folder);
  const [confirm, setConfirm] = useState<"delete" | "force" | null>(null);
  const [usedIn, setUsedIn] = useState<Usage[] | null>(null);
  const [version, setVersion] = useState(0);
  const usage = useQuery({ queryKey: ["admin", "media", "usage", m.id], queryFn: () => unwrap(api.get<{ usedIn: Usage[] }>(`/admin/media/${m.id}/usage`)) });
  const save = useMutation({
    mutationFn: () => unwrap(api.put(`/admin/media/${m.id}`, { name, alt, folder })),
    onSuccess: () => onChanged("Details saved"), onError: (e) => onChanged(`Not saved: ${(e as Error).message}`, "error"),
  });
  const remove = useMutation({
    mutationFn: async (force: boolean) => {
      const r = await api.del<{ usedIn?: Usage[] }>(`/admin/media/${m.id}${force ? "?force=true" : ""}`);
      if (!r.ok && r.status === 409) { setUsedIn(((r.body as { usedIn?: Usage[] })?.usedIn) ?? []); setConfirm("force"); return false; }
      if (!r.ok) throw new Error(r.error);
      return true;
    },
    onSuccess: (deleted) => { if (deleted) { setConfirm(null); onClose(); onChanged("Picture removed"); } },
    onError: (e) => { setConfirm(null); onChanged(`Not removed: ${(e as Error).message}`, "error"); },
  });
  async function replace(file: File) {
    const fd = new FormData(); fd.append("file", file);
    const r = await uploadForm(`/admin/media/${m.id}/replace`, fd, { timeoutMs: 120000 });
    if (r.ok) { setVersion(version + 1); onChanged("Picture replaced everywhere it is used"); } else onChanged(`Not replaced: ${r.error}`, "error");
  }
  const copy = async () => { try { await navigator.clipboard.writeText(m.url); onChanged("Address copied"); } catch { onChanged("Could not copy. Select the address and copy it yourself.", "error"); } };
  const places = usage.data?.usedIn ?? [];
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Picture details" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl">
        <div className="flex justify-between gap-3"><h2 className="text-xl font-semibold">Picture details</h2><button type="button" className="btn btn-ghost !min-h-10" onClick={onClose}>Close</button></div>
        {/* eslint-disable-next-line @next/next/no-img-element -- library images are served by the API */}
        <img src={`${m.url}${version ? `?v=${version}` : ""}`} alt={m.alt ?? ""} className="mt-4 max-h-80 w-full rounded-xl bg-paper-2 object-contain" />
        <p className="mt-2 text-sm text-muted">{m.format} · {kb(m.sizeBytes)}{m.width ? ` · ${m.width}×${m.height} pixels` : ""} · added {when(m.createdAt)}</p>
        <div className="mt-3 flex gap-2"><input readOnly className="field font-mono text-xs" value={m.url} aria-label="Picture address" onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-ghost !min-h-11" onClick={copy}><Copy size={15} aria-hidden /> Copy</button></div>
        <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div><label className="label" htmlFor="m-name">Name</label><input id="m-name" className="field" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="m-alt">Description (read aloud to blind visitors)</label><input id="m-alt" className="field" value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. ESP32 board wired to a soil moisture sensor" /></div>
          <div><label className="label" htmlFor="m-folder">Folder</label><input id="m-folder" className="field" value={folder} maxLength={60} onChange={(e) => setFolder(e.target.value)} /></div>
          <button className="btn btn-dark !min-h-11" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save details"}</button>
        </form>
        <div className="mt-6 rounded-xl bg-paper-2 p-4 text-sm">
          <p className="font-semibold">Where this picture is used</p>
          {usage.isLoading ? <p className="mt-1 text-muted">Checking…</p> : places.length === 0 ? <p className="mt-1 text-muted">Not used anywhere yet.</p> : <ul className="mt-1 list-disc pl-5">{places.map((p, i) => <li key={i}>{p.kind}: {p.name}</li>)}</ul>}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <label className="btn btn-ghost !min-h-11 cursor-pointer"><RefreshCw size={15} aria-hidden /> Replace with a new picture<input type="file" accept={m.format === "PNG" ? "image/png" : m.format === "WebP" ? "image/webp" : "image/jpeg"} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) replace(f); e.target.value = ""; }} /></label>
          <button type="button" className="btn btn-ghost !min-h-11 text-red-800" onClick={() => setConfirm("delete")}><Trash2 size={15} aria-hidden /> Remove picture</button>
        </div>
        <p className="mt-2 text-xs text-muted">Replacing keeps the same address, so every page using this picture shows the new one. The new file must be the same type ({m.format}).</p>
        <Confirm open={confirm === "delete"} danger title="Remove this picture?" confirmLabel="Remove" busy={remove.isPending} onCancel={() => setConfirm(null)} onConfirm={() => remove.mutate(false)}>
          {places.length ? `It is used in ${places.length} place${places.length === 1 ? "" : "s"}. You will be asked again.` : "This cannot be undone."}
        </Confirm>
        <Confirm open={confirm === "force"} danger title="This picture is still in use" confirmLabel="Remove anyway" busy={remove.isPending} onCancel={() => setConfirm(null)} onConfirm={() => remove.mutate(true)}>
          <p>Removing it leaves an empty space in:</p>
          <ul className="mt-2 list-disc pl-5">{(usedIn ?? []).map((p, i) => <li key={i}>{p.kind}: {p.name}</li>)}</ul>
          <p className="mt-2">Choose another picture there first if you can.</p>
        </Confirm>
      </aside>
    </div>
  );
}
