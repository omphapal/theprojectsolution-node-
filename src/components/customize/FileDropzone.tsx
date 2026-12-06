"use client";
import { useEffect, useId, useRef, useState } from "react";
import { FileText, ImagePlus, Replace, X } from "lucide-react";
import { MAX_FILES, MAX_FILE_MB, checkFile, formatBytes, type FileKind } from "@/lib/customize";

export type PickedFile = { id: string; file: File; kind: FileKind; preview?: string };

let seq = 0;
const nextId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * Drag-and-drop (or click/keyboard) picker for one kind of attachment. Every file is checked in the browser (type by
 * content, size) before it is listed; the server checks again on submit. Images get a local preview (object URL,
 * revoked when removed). `total` is the number of files already picked across all pickers, for the shared limit.
 */
export default function FileDropzone({ kind, label, hint, files, total, onChange, disabled }: {
  kind: FileKind;
  label: string;
  hint: string;
  files: PickedFile[];
  total: number;
  onChange: (next: PickedFile[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<string | null>(null);
  const [over, setOver] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const latest = useRef(files);
  latest.current = files;
  useEffect(() => () => { for (const f of latest.current) if (f.preview) URL.revokeObjectURL(f.preview); }, []);

  const accept = kind === "image" ? ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" : ".pdf,application/pdf";

  async function add(list: FileList | File[] | null, replaceId?: string) {
    if (!list || disabled) return;
    const incoming = Array.from(list);
    const problems: string[] = [];
    const accepted: PickedFile[] = [];
    let room = MAX_FILES - total + (replaceId ? 1 : 0);
    for (const file of incoming) {
      if (room <= 0) { problems.push(`You can attach at most ${MAX_FILES} files in total.`); break; }
      const res = await checkFile(file);
      if ("error" in res) { problems.push(res.error); continue; }
      if (res.kind !== kind) { problems.push(`“${file.name}” is ${res.kind === "pdf" ? "a PDF; add it under Documents" : "an image; add it under Reference images"}.`); continue; }
      if (files.some((f) => f.file.name === file.name && f.file.size === file.size && f.id !== replaceId)) { problems.push(`“${file.name}” is already attached.`); continue; }
      accepted.push({ id: nextId(), file, kind, preview: kind === "image" ? URL.createObjectURL(file) : undefined });
      room--;
      if (replaceId) break;
    }
    setErrors(problems);
    if (!accepted.length) return;
    if (replaceId) {
      const old = files.find((f) => f.id === replaceId);
      if (old?.preview) URL.revokeObjectURL(old.preview);
      onChange(files.map((f) => (f.id === replaceId ? accepted[0] : f)));
    } else onChange([...files, ...accepted]);
  }

  function remove(target: PickedFile) {
    if (target.preview) URL.revokeObjectURL(target.preview);
    onChange(files.filter((f) => f.id !== target.id));
    setErrors([]);
  }

  const Icon = kind === "image" ? ImagePlus : FileText;
  return (
    <div className="min-w-0">
      <p id={`${id}-label`} className="label">{label} <span className="font-normal text-muted">(optional)</span></p>
      <div
        role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed px-4 py-6 text-center transition-colors ${over ? "border-violet bg-violet-soft" : "border-line-strong bg-card"} ${disabled ? "opacity-60" : ""}`}>
        <Icon size={26} className="text-violet" aria-hidden />
        <p className="text-sm text-ink-2"><span className="hidden sm:inline">Drag {kind === "image" ? "images" : "PDFs"} here, or </span>
          <button type="button" className="link font-semibold" onClick={() => input.current?.click()} disabled={disabled}>choose {kind === "image" ? "images" : "PDF files"}</button>
        </p>
        <p id={`${id}-hint`} className="text-xs text-muted">{hint} Up to {MAX_FILE_MB} MB each, {MAX_FILES} files in total.</p>
        <input ref={input} type="file" multiple accept={accept} className="sr-only" tabIndex={-1} aria-hidden data-testid={`files-${kind}`}
          onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        <input ref={replaceInput} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-hidden
          onChange={(e) => { const id = replacing.current; replacing.current = null; if (id) void add(e.target.files, id); e.target.value = ""; }} />
      </div>
      {errors.length > 0 && <ul role="alert" className="err mt-2 space-y-0.5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {files.length > 0 && (
        <ul className={`mt-3 grid gap-2 ${kind === "image" ? "grid-cols-2 sm:grid-cols-3" : ""}`} aria-label={`${label}: ${files.length} attached`}>
          {files.map((f) => (
            <li key={f.id} className={`relative min-w-0 overflow-hidden rounded-xl border border-line bg-card ${kind === "image" ? "" : "flex items-center gap-3 px-3 py-2"}`}>
              {kind === "image" && f.preview && (
                // Local blob preview of the student's own file; next/image cannot optimise blob URLs.
                <img src={f.preview} alt={`Preview of ${f.file.name}`} className="aspect-[4/3] w-full object-cover" />
              )}
              {kind === "pdf" && <FileText size={22} className="shrink-0 text-violet" aria-hidden />}
              <div className={`min-w-0 ${kind === "image" ? "px-2.5 py-2" : "flex-1"}`}>
                <p className="truncate text-sm font-semibold" title={f.file.name}>{f.file.name}</p>
                <p className="text-xs text-muted">{kind === "pdf" ? "PDF · " : ""}{formatBytes(f.file.size)}</p>
              </div>
              <div className={`flex gap-1 ${kind === "image" ? "absolute right-1.5 top-1.5" : ""}`}>
                <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-card/90 text-ink ring-1 ring-line hover:bg-paper" disabled={disabled}
                  onClick={() => { replacing.current = f.id; replaceInput.current?.click(); }} aria-label={`Replace ${f.file.name}`} title="Replace"><Replace size={16} aria-hidden /></button>
                <button type="button" className="grid h-9 w-9 place-items-center rounded-full bg-card/90 text-ink ring-1 ring-line hover:bg-paper" disabled={disabled}
                  onClick={() => remove(f)} aria-label={`Remove ${f.file.name}`} title="Remove"><X size={16} aria-hidden /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {files.length === 0 && <p className="sr-only">No {kind === "image" ? "images" : "documents"} attached.</p>}
    </div>
  );
}
