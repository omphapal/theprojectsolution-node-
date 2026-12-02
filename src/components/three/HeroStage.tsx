"use client";
import dynamic from "next/dynamic";
import { useSceneMode } from "./useSceneMode";

const Scene = dynamic(() => import("./RoboticArmScene"), { ssr: false });

/** Static technical-drawing fallback (mobile, reduced motion, low power, no WebGL). */
function StaticArm() {
  return (
    <svg viewBox="0 0 400 420" className="h-full w-full" role="img" aria-label="Technical drawing of an articulated robotic arm">
      <rect width="400" height="420" fill="#211026" />
      <g stroke="#fff" strokeOpacity=".07">
        {Array.from({ length: 15 }).map((_, i) => (
          <g key={i}><path d={`M${i * 28} 0V420`} /><path d={`M0 ${i * 28}H400`} /></g>
        ))}
      </g>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="170" cy="360" rx="95" ry="16" fill="#14161a" stroke="#fff" strokeOpacity=".3" />
        <rect x="140" y="310" width="60" height="50" rx="8" fill="#2b3038" stroke="#fff" strokeOpacity=".4" />
        <path d="M170 310 L215 180" stroke="#2b3038" strokeWidth="30" />
        <path d="M170 310 L215 180" stroke="#fff" strokeOpacity=".35" strokeWidth="1" />
        <path d="M215 180 L290 120" stroke="#2b3038" strokeWidth="24" />
        <path d="M290 120 L322 150" stroke="#2b3038" strokeWidth="16" />
        <circle cx="215" cy="180" r="18" fill="#f26b1d" />
        <circle cx="170" cy="305" r="20" fill="#580070" />
        <circle cx="290" cy="120" r="14" fill="#a878b6" />
        <path d="M322 150 l14 10 M322 150 l-6 16" stroke="#d9d4ca" strokeWidth="5" />
      </g>
    </svg>
  );
}

export default function HeroStage() {
  const mode = useSceneMode();
  return (
    <div className="relative h-full w-full">
      {mode === "3d" ? <Scene /> : <StaticArm />}
    </div>
  );
}
