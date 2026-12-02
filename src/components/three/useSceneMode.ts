"use client";
import { useEffect, useState } from "react";

/** "3d" only when the device can comfortably run it; otherwise "static" (image/SVG fallback). */
export function useSceneMode(): "pending" | "3d" | "static" {
  const [mode, setMode] = useState<"pending" | "3d" | "static">("pending");
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const lowCpu = (navigator.hardwareConcurrency ?? 8) <= 2;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let webgl = false;
    try {
      const c = document.createElement("canvas");
      webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {}
    setMode(!reduced && !small && !lowCpu && !saveData && webgl ? "3d" : "static");
  }, []);
  return mode;
}
