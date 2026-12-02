"use client";
import dynamic from "next/dynamic";
import { useSceneMode } from "./useSceneMode";
import Image from "next/image";

const Viewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-2xl bg-navy/90 md:h-[520px]" aria-hidden />,
});

/**
 * Lazy-loads the heavy viewer only when a real model exists and the device supports it.
 * On low-power devices the visitor gets the poster image and an explicit "Load 3D" button.
 */
export default function ModelStage({ url, label, poster }: { url: string; label: string; poster?: string }) {
  const mode = useSceneMode();
  if (mode === "pending") return <div className="h-[420px] rounded-2xl bg-navy/90 md:h-[520px]" aria-hidden />;
  if (mode === "static") return <StaticWithOptIn url={url} label={label} poster={poster} />;
  return <Viewer url={url} label={label} />;
}

import { useState } from "react";
function StaticWithOptIn({ url, label, poster }: { url: string; label: string; poster?: string }) {
  const [on, setOn] = useState(false);
  if (on) return <Viewer url={url} label={label} />;
  return (
    <div className="relative flex h-[320px] items-center justify-center overflow-hidden rounded-2xl bg-navy">
      {poster && <Image src={poster} alt={label} fill className="object-cover opacity-60" sizes="100vw" />}
      <button type="button" onClick={() => setOn(true)} className="btn btn-primary relative">Load interactive 3D model</button>
    </div>
  );
}
