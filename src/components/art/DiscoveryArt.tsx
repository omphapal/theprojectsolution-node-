"use client";
import { useId } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";

/**
 * Original illustration for "Pick or request a topic": a laptop showing an abstract project-discovery layout,
 * a tablet with customisation controls, and floating domain glyphs, on a warm desk.
 * Abstract shapes only, no words and no imitation of the real interface, so it reads as an illustration, not a screenshot.
 * Deterministic markup (no randomness), so server and client render identically.
 */
const C = { plum: "#45065e", violet: "#5b1d86", ember: "#e0854a", emberSoft: "#f6d9c4", paper: "#fbf8f3", ink: "#19131f", line: "#e6dfd6",
  iot: "#2f7272", ai: "#6b2e93", android: "#4a7a5c", python: "#b07a2e", web: "#3f5f86", robotics: "#8a5a4a" };

const CARDS = [
  { c: C.iot, soft: "#e2eded", g: "chip" }, { c: C.android, soft: "#e5ede6", g: "phone" }, { c: C.ai, soft: "#efe8f3", g: "neural" },
  { c: C.python, soft: "#f4ead9", g: "wave" }, { c: C.web, soft: "#e5eaf1", g: "chart" }, { c: C.robotics, soft: "#f2e8e3", g: "robot" },
] as const;

function Glyph({ g, c, x, y, s = 1 }: { g: string; c: string; x: number; y: number; s?: number }) {
  const t = `translate(${x} ${y}) scale(${s})`;
  const p = { fill: "none", stroke: c, strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (g) {
    case "chip": return <g transform={t}><rect x="-11" y="-11" width="22" height="22" rx="4" {...p} /><rect x="-5" y="-5" width="10" height="10" rx="1.5" fill={c} />{[-6, 0, 6].map((d) => <g key={d} {...p}><path d={`M${d} -11v-5M${d} 11v5M-11 ${d}h-5M11 ${d}h5`} /></g>)}</g>;
    case "phone": return <g transform={t}><rect x="-9" y="-15" width="18" height="30" rx="4" {...p} /><path d="M-3 10h6" {...p} /><rect x="-5" y="-9" width="10" height="12" rx="2" fill={c} opacity=".35" /></g>;
    case "neural": return <g transform={t}><path d="M-12 -8L0 0L12 -8M-12 8L0 0L12 8M-12 -8V8M12 -8V8" {...p} strokeWidth={1.6} />{[[-12, -8], [-12, 8], [0, 0], [12, -8], [12, 8]].map(([a, b]) => <circle key={`${a}${b}`} cx={a} cy={b} r="3.6" fill={c} />)}</g>;
    case "wave": return <g transform={t}><path d="M-15 0h4l3-9 5 18 4-14 3 8 3-3h8" {...p} /></g>;
    case "chart": return <g transform={t}><path d="M-14 12V-12M-14 12h28" {...p} /><path d="M-9 6l6-7 5 4 8-10" {...p} stroke={C.ember} /></g>;
    case "robot": return <g transform={t}><rect x="-11" y="-8" width="22" height="16" rx="5" {...p} /><circle cx="-4.5" cy="0" r="2.4" fill={c} /><circle cx="4.5" cy="0" r="2.4" fill={c} /><path d="M0 -8v-6M-14 0h-3M14 0h3" {...p} /></g>;
    default: return null;
  }
}

export default function DiscoveryArt({ still = false, className = "", label = "Illustration: choosing and customising a project on a laptop and tablet" }: { still?: boolean; className?: string; label?: string }) {
  const reduce = useReducedMotion();
  // Unique per instance (the same art can appear twice on a page); useId is identical on server and client.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const k = (name: string) => `da${uid}-${name}`;
  const u = (name: string) => `url(#${k(name)})`;
  const animate = !still && !reduce;
  const v = (variants: Variants) => (animate ? { variants } : {});
  const rise: Variants = { hidden: { opacity: 0, y: 26 }, show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } } };
  const card = (i: number): Variants => ({ hidden: { opacity: 0, scale: 0.7 }, show: { opacity: 1, scale: 1, transition: { delay: 0.35 + i * 0.08, type: "spring", stiffness: 260, damping: 22 } } });
  const ring: Variants = { hidden: { pathLength: 0, opacity: 0 }, show: { pathLength: 1, opacity: 1, transition: { delay: 1.05, duration: 0.7, ease: "easeInOut" } } };
  const tablet: Variants = { hidden: { opacity: 0, x: 60, rotate: 2 }, show: { opacity: 1, x: 0, rotate: 0, transition: { delay: 0.55, duration: 1, ease: [0.22, 1, 0.36, 1] } } };
  const knob = (to: number, i: number): Variants => ({ hidden: { x: 0 }, show: { x: to, transition: { delay: 1.3 + i * 0.15, duration: 0.9, ease: [0.65, 0, 0.35, 1] } } });
  const fill = (i: number): Variants => ({ hidden: { fill: "#e6dfd6" }, show: { fill: C.violet, transition: { delay: 1.2 + i * 0.12, duration: 0.2 } } });
  const fly: Variants = { hidden: { opacity: 0, x: -170, y: -40, scale: 0.8 }, show: { opacity: 1, x: 0, y: 0, scale: 1, transition: { delay: 1.6, duration: 0.9, ease: [0.22, 1, 0.36, 1] } } };

  return (
    <motion.svg viewBox="0 0 800 600" role="img" aria-label={label} className={`block h-full w-full ${className}`} preserveAspectRatio="xMidYMid slice"
      {...(animate ? { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "-12% 0px" } } : {})}>
      <defs>
        <linearGradient id={k("bg")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a1436" /><stop offset=".6" stopColor="#1a1020" /><stop offset="1" stopColor="#120c15" /></linearGradient>
        <radialGradient id={k("glow-v")} cx=".25" cy=".25" r=".55"><stop offset="0" stopColor="#7a3aa8" stopOpacity=".55" /><stop offset="1" stopColor="#7a3aa8" stopOpacity="0" /></radialGradient>
        <radialGradient id={k("glow-e")} cx=".85" cy=".12" r=".45"><stop offset="0" stopColor={C.ember} stopOpacity=".45" /><stop offset="1" stopColor={C.ember} stopOpacity="0" /></radialGradient>
        <linearGradient id={k("desk")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2a31" /><stop offset="1" stopColor="#1d151a" /></linearGradient>
        <linearGradient id={k("screen")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fffdf9" /><stop offset="1" stopColor="#f3eee6" /></linearGradient>
        <linearGradient id={k("metal")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a4d57" /><stop offset=".5" stopColor="#3b3039" /><stop offset="1" stopColor="#231c22" /></linearGradient>
        <linearGradient id={k("sheen")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <filter id={k("soft")} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
        <clipPath id={k("display")}><rect x="162" y="146" width="376" height="236" rx="6" /></clipPath>
      </defs>

      <rect width="800" height="600" fill={u("bg")} />
      <rect width="800" height="600" fill={u("glow-v")} />
      <rect width="800" height="600" fill={u("glow-e")} />
      <g stroke="#fff" strokeOpacity=".05">{Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${i * 64} 0V430`} />)}{Array.from({ length: 7 }, (_, i) => <path key={`h${i}`} d={`M0 ${i * 64 + 22}H800`} />)}</g>

      {/* Desk */}
      <path d="M0 430 H800 V600 H0Z" fill={u("desk")} />
      <path d="M0 430 H800" stroke={C.ember} strokeOpacity=".35" strokeWidth="1.5" />
      <ellipse cx="345" cy="452" rx="250" ry="16" fill="#000" opacity=".55" filter={u("soft")} />
      <ellipse cx="610" cy="532" rx="120" ry="12" fill="#000" opacity=".5" filter={u("soft")} />

      {/* Plant, back left */}
      <g transform="translate(70 330)">
        <path d="M30 100 C 0 60, -6 30, 6 -10 M30 100 C 34 50, 50 20, 74 0 M30 100 C 20 70, 30 40, 34 6" stroke="#4a7a5c" strokeWidth="3" fill="none" strokeLinecap="round" />
        {[[6, -10, -30], [74, 0, 40], [34, 6, 0], [14, 40, -50], [52, 36, 50]].map(([x, y, r]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="9" ry="20" transform={`rotate(${r} ${x} ${y})`} fill="#5f9672" opacity=".9" />)}
        <path d="M8 96 h44 l-6 34 h-32z" fill="#e9dccd" /><path d="M8 96 h44" stroke="#fff" strokeOpacity=".6" />
      </g>

      {/* Laptop */}
      <motion.g {...v(rise)}>
        <rect x="150" y="134" width="400" height="262" rx="16" fill="#0f0b12" />
        <rect x="150" y="134" width="400" height="262" rx="16" fill="none" stroke="#fff" strokeOpacity=".12" />
        <rect x="162" y="146" width="376" height="236" rx="6" fill={u("screen")} />
        <g clipPath={u("display")}>
          {/* top bar */}
          <rect x="162" y="146" width="376" height="26" fill="#fff" />
          {[0, 1, 2].map((i) => <circle key={i} cx={176 + i * 11} cy="159" r="3.2" fill={["#e5b4a0", "#ecd39a", "#b5d3bd"][i]} />)}
          <rect x="300" y="152" width="120" height="14" rx="7" fill="#f1ebe3" /><circle cx="310" cy="159" r="3.5" fill="none" stroke="#b9ada1" strokeWidth="1.5" />
          <rect x="488" y="152" width="40" height="14" rx="7" fill={C.violet} />
          {/* filter rail */}
          {CARDS.map((k, i) => <g key={i}><circle cx="178" cy={192 + i * 22} r="4" fill={k.c} /><rect x="188" y={189 + i * 22} width={i % 2 ? 34 : 44} height="6" rx="3" fill="#d9d0c5" /></g>)}
          <rect x="172" y="330" width="58" height="18" rx="9" fill={C.emberSoft} />
          {/* project cards */}
          {CARDS.map((k, i) => {
            const x = 246 + (i % 3) * 96, y = 182 + Math.floor(i / 3) * 98;
            return (
              <motion.g key={i} {...v(card(i))} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
                <rect x={x} y={y} width="86" height="88" rx="9" fill="#fff" stroke={C.line} />
                <rect x={x + 5} y={y + 5} width="76" height="44" rx="6" fill={k.soft} />
                <Glyph g={k.g} c={k.c} x={x + 43} y={y + 27} s={0.95} />
                <rect x={x + 7} y={y + 57} width="58" height="6" rx="3" fill="#3a3140" opacity=".75" />
                <rect x={x + 7} y={y + 69} width="40" height="5" rx="2.5" fill="#cfc5ba" />
              </motion.g>
            );
          })}
          {/* selection on the IoT card */}
          <motion.rect x="242" y="178" width="94" height="96" rx="12" fill="none" stroke={C.ember} strokeWidth="2.6" {...v(ring)} />
        </g>
        <path d="M108 396 H592 L572 414 H128Z" fill={u("metal")} />
        <rect x="320" y="396" width="60" height="5" rx="2.5" fill="#1b151a" opacity=".6" />
        <path d="M162 146 L330 146 L250 382 L162 382Z" fill={u("sheen")} opacity=".35" />
      </motion.g>

      {/* Tablet with customisation controls */}
      <motion.g {...v(tablet)} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <g transform="rotate(-6 610 370)">
          <rect x="500" y="220" width="226" height="300" rx="24" fill="#110d13" />
          <rect x="500" y="220" width="226" height="300" rx="24" fill="none" stroke="#fff" strokeOpacity=".14" />
          <rect x="511" y="231" width="204" height="278" rx="15" fill={C.paper} />
          {/* step progress, 7 steps */}
          {Array.from({ length: 7 }, (_, i) => <motion.rect key={i} x={524 + i * 26} y="246" width="20" height="5" rx="2.5" fill={i < 4 ? C.violet : "#e6dfd6"} {...(animate && i < 4 ? { variants: fill(i) } : {})} />)}
          {/* chosen domain chip */}
          <rect x="524" y="264" width="178" height="52" rx="12" fill="#e2eded" />
          <circle cx="548" cy="290" r="15" fill="#fff" /><Glyph g="chip" c={C.iot} x={548} y={290} s={0.62} />
          <rect x="570" y="280" width="78" height="7" rx="3.5" fill="#1f5252" /><rect x="570" y="294" width="54" height="5" rx="2.5" fill="#9cbcbc" />
          <circle cx="686" cy="290" r="9" fill={C.iot} /><path d="M682 290l3 3 5-6" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          {/* sliders */}
          {[46, 104, 70].map((to, i) => (
            <g key={i}>
              <rect x="524" y={334 + i * 34} width="62" height="5" rx="2.5" fill="#cfc5ba" />
              <rect x="590" y={334 + i * 34} width="112" height="6" rx="3" fill="#ece5dc" />
              <rect x="590" y={334 + i * 34} width={to + 4} height="6" rx="3" fill={C.violet} opacity=".35" />
              <motion.circle cx={animate ? 594 : 594 + to} cy={337 + i * 34} r="8" fill="#fff" stroke={C.violet} strokeWidth="2.5" {...v(knob(to, i))} />
            </g>
          ))}
          {/* toggles */}
          {[0, 1].map((i) => <g key={i}><rect x="524" y={440 + i * 22} width={i ? 70 : 92} height="5" rx="2.5" fill="#cfc5ba" /><rect x="672" y={434 + i * 22} width="30" height="16" rx="8" fill={i ? "#e6dfd6" : C.iot} /><circle cx={i ? 680 : 694} cy={442 + i * 22} r="6" fill="#fff" /></g>)}
          <rect x="524" y="482" width="178" height="16" rx="8" fill={C.violet} />
        </g>
      </motion.g>

      {/* The selected card lifting toward the tablet */}
      <motion.g {...v(fly)}>
        <g transform="rotate(-6 560 196)">
          <rect x="520" y="150" width="92" height="94" rx="12" fill="#fff" stroke={C.ember} strokeWidth="2" />
          <rect x="526" y="156" width="80" height="46" rx="7" fill="#e2eded" />
          <Glyph g="chip" c={C.iot} x={566} y={179} />
          <rect x="528" y="210" width="60" height="6" rx="3" fill="#3a3140" opacity=".75" /><rect x="528" y="222" width="42" height="5" rx="2.5" fill="#cfc5ba" />
        </g>
      </motion.g>

      {/* Floating domain glyphs */}
      {[{ g: "neural", c: "#c9a8e6", x: 108, y: 120, d: 0 }, { g: "phone", c: "#a9d3b8", x: 640, y: 104, d: 1.2 }, { g: "wave", c: "#f0c49e", x: 92, y: 268, d: 2.1 }].map((f) => (
        <g key={f.g} className={animate ? "art-float" : undefined} style={{ animationDelay: `${f.d}s` }}>
          <circle cx={f.x} cy={f.y} r="30" fill="#fff" fillOpacity=".08" stroke="#fff" strokeOpacity=".22" />
          <Glyph g={f.g} c={f.c} x={f.x} y={f.y} s={0.9} />
        </g>
      ))}

      {/* Notebook and pencil, front */}
      <g transform="rotate(-8 230 520)">
        <rect x="150" y="470" width="170" height="110" rx="8" fill="#f1e7da" />
        <rect x="150" y="470" width="14" height="110" rx="4" fill={C.ember} opacity=".85" />
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M176 ${492 + i * 14} H304`} stroke="#d8cbbb" />)}
        <path d="M182 499 q 20 -8 40 0 t 40 0" stroke={C.violet} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" />
      </g>
      <g transform="rotate(-24 400 540)"><rect x="330" y="534" width="140" height="9" rx="4.5" fill={C.ember} /><path d="M470 534 l16 4.5 -16 4.5z" fill="#e9d2b8" /><rect x="324" y="534" width="10" height="9" rx="2" fill="#c9bcb0" /></g>
    </motion.svg>
  );
}
