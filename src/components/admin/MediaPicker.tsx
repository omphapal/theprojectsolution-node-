"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Upload, X } from "lucide-react";
import { api, qs, uploadForm } from "@/lib/api/client";
import { unwrap } from "./ui";

export type MediaItem = { id: number; url: string; name: string; alt?: string; folder: string; format: string; width?: number; height?: number; sizeBytes: number; createdAt: string; updatedAt?: string };
export type MediaPage = { items: MediaItem[]; total: number; folders: { folder: string; count: number }[] };
export const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Uploads one picture to the media library. Resolves with the stored item, or throws the server's message. */
export async function uploadImage(file: File, folder?: string, alt?: string, onProgress?: (f: number) => void): Promise<MediaItem & { duplicate?: boolean; optimised?: boolean; originalBytes?: number }> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await uploadForm<MediaItem & { duplicate?: boolean }>("/admin/media" + qs({ folder, alt }), fd, { onProgress, timeoutMs: 120000 });
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/** "Choose image" button: pick from the library or upload a new picture. Gives back the picture's address. */
export default function MediaPicker({ value, onChange, label = "Choose image", folder }: { value?: string; onChange: (url: string, alt?: string) => void; label?: string; folder?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <div className="flex flex-wrap items-center gap-3">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- library images are served by the API
        <img src={value} alt="" className="h-16 w-24 rounded-lg border border-line object-cover" />
      ) : <span className="grid h-16 w-24 place-items-center rounded-lg border border-dashed border-line text-muted"><ImageIcon size={20} aria-hidden /></span>}
      <button type="button" className="btn btn-ghost !min-h-11" onClick={() => setOpen(true)}>{value ? "Change image" : label}</button>
      {value && <button type="button" className="text-sm underline" onClick={() => onChange("")}>Remove image</button>}
      <dialog ref={ref} onCancel={(e) => { e.preventDefault(); setOpen(false); }} className="w-[min(56rem,calc(100vw-2rem))] rounded-2xl p-0 backdrop:bg-black/40" aria-label="Choose an image">
        {open && <PickerBody folder={folder} onPick={(m) => { onChange(m.url, m.alt); setOpen(false); }} onClose={() => setOpen(false)} />}
      </dialog>
    </div>
  );
}

function PickerBody({ onPick, onClose, folder }: { onPick: (m: MediaItem) => void; onClose: () => void; folder?: string }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "media", "picker", q], queryFn: () => unwrap(api.get<MediaPage>("/admin/media" + qs({ q, pageSize: 60 }))) });
  async function upload(file: File) {
    setErr(null); setBusy(0);
    try { const m = await uploadImage(file, folder, undefined, (f) => setBusy(Math.round(f * 100))); qc.invalidateQueries({ queryKey: ["admin", "media"] }); onPick(m); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }
  return (
    <div className="p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Choose an image</h2><button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper-2" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
      <div className="mt-4 flex flex-wrap gap-3">
        <label className="btn btn-dark !min-h-11 cursor-pointer"><Upload size={17} aria-hidden /> Upload new picture<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} /></label>
        <input className="field max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or description" aria-label="Search images" />
      </div>
      {busy !== null && <p className="mt-3 text-sm" role="status">Uploading… {busy}%</p>}
      {err && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">{err}</p>}
      <p className="mt-2 text-xs text-muted">JPG, PNG or WebP. Large pictures are made smaller automatically.</p>
      {list.data && list.data.items.length === 0 && <p className="mt-6 text-center text-muted">No pictures yet. Upload the first one.</p>}
      <ul className="mt-4 grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
        {list.data?.items.map((m) => (
          <li key={m.id}><button type="button" onClick={() => onPick(m)} className="block w-full overflow-hidden rounded-xl border border-line text-left hover:ring-2 hover:ring-violet-ink">
            {/* eslint-disable-next-line @next/next/no-img-element -- library images are served by the API */}
            <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="aspect-[4/3] w-full bg-paper-2 object-cover" />
            <span className="block truncate px-2 py-1.5 text-xs">{m.name}</span>
          </button></li>
        ))}
      </ul>
    </div>
  );
}
