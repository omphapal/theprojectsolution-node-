"use client";
import { useId } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";

/**
 * Original illustration for "Viva Preparation & Guide Revisions": a warm, lamp-lit desk with a laptop showing
 * presentation slides (an architecture diagram), an open project report with a guide's red-pen annotations,
 * an annotated flowchart, a checklist notebook, sticky notes and a pen.
 * Abstract shapes only, no words. Deterministic markup.
 */
const C = { plum: "#45065e", violet: "#5b1d86", ember: "#e0854a", red: "#c4472f", paper: "#fbf6ee", page: "#fffaf2", ink: "#2a2230", rule: "#e2d6c6", moss: "#4a7a5c" };

export default function VivaArt({ still = false, className = "", label = "Illustration: viva preparation desk with presentation slides, an annotated project report and a checklist" }: { still?: boolean; className?: string; label?: string }) {
  const reduce = useReducedMotion();
  // Unique per instance (the same art can appear twice on a page); useId is identical on server and client.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const k = (name: string) => `va${uid}-${name}`;
  const u = (name: string) => `url(#${k(name)})`;
  const animate = !still && !reduce;
  const v = (variants: Variants) => (animate ? { variants } : {});
  const draw = (delay: number, duration = 0.8): Variants => ({ hidden: { pathLength: 0, opacity: 0 }, show: { pathLength: 1, opacity: 1, transition: { delay, duration, ease: "easeInOut" } } });
  const settle = (delay: number, y = 22): Variants => ({ hidden: { opacity: 0, y }, show: { opacity: 1, y: 0, transition: { delay, duration: 0.9, ease: [0.22, 1, 0.36, 1] } } });
  const slideA: Variants = { hidden: { opacity: 1 }, show: { opacity: 0, transition: { delay: 1.9, duration: 0.5 } } };
  const slideB: Variants = { hidden: { opacity: 0, x: 18 }, show: { opacity: 1, x: 0, transition: { delay: 2.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } };
  const lamp: Variants = { hidden: { opacity: 0.4 }, show: { opacity: 1, transition: { duration: 1.6, ease: "easeOut" } } };
  const tick = (i: number): Variants => draw(1.1 + i * 0.28, 0.35);

  const reportLines = (x: number, y: number, n: number, w: number) => Array.from({ length: n }, (_, i) => (
    <rect key={i} x={x} y={y + i * 11} width={i % 4 === 3 ? w * 0.62 : w} height="4.5" rx="2.25" fill="#d3c6b5" />
  ));

  return (
    <motion.svg viewBox="0 0 800 600" role="img" aria-label={label} className={`block h-full w-full ${className}`} preserveAspectRatio="xMidYMid slice"
      {...(animate ? { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "-12% 0px" } } : {})}>
      <defs>
        <linearGradient id={k("bg")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b1a1f" /><stop offset=".55" stopColor="#1c1317" /><stop offset="1" stopColor="#130d10" /></linearGradient>
        <radialGradient id={k("lamp")} cx=".2" cy=".05" r=".8"><stop offset="0" stopColor="#ffc48f" stopOpacity=".55" /><stop offset=".45" stopColor="#e0854a" stopOpacity=".18" /><stop offset="1" stopColor="#e0854a" stopOpacity="0" /></radialGradient>
        <radialGradient id={k("violet")} cx=".92" cy=".9" r=".5"><stop offset="0" stopColor="#6b2e93" stopOpacity=".4" /><stop offset="1" stopColor="#6b2e93" stopOpacity="0" /></radialGradient>
        <linearGradient id={k("desk")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a3e32" /><stop offset="1" stopColor="#2a1c17" /></linearGradient>
        <linearGradient id={k("slide")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a1436" /><stop offset="1" stopColor="#45065e" /></linearGradient>
        <linearGradient id={k("pageL")} x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#e9dccb" /><stop offset=".08" stopColor={C.page} /></linearGradient>
        <linearGradient id={k("pageR")} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#e9dccb" /><stop offset=".08" stopColor={C.page} /></linearGradient>
        <filter id={k("soft")} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="12" /></filter>
        <clipPath id={k("display")}><rect x="92" y="128" width="300" height="186" rx="5" /></clipPath>
      </defs>

      <rect width="800" height="600" fill={u("bg")} />
      <motion.rect width="800" height="600" fill={u("lamp")} {...v(lamp)} />
      <rect width="800" height="600" fill={u("violet")} />
      {/* bookshelf hint */}
      <g opacity=".22">{[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={560 + i * 26} y={70 + (i % 3) * 8} width="20" height={110 - (i % 3) * 8} rx="3" fill={["#8a5a4a", "#6b2e93", "#b07a2e", "#3d5578", "#4a7a5c", "#8a5a4a", "#e0854a"][i]} />)}<rect x="548" y="180" width="200" height="6" fill="#a08a7a" /></g>

      {/* Desk */}
      <path d="M0 360 H800 V600 H0Z" fill={u("desk")} />
      <path d="M0 360 H800" stroke="#ffcf9e" strokeOpacity=".3" />
      <ellipse cx="240" cy="352" rx="190" ry="12" fill="#000" opacity=".5" filter={u("soft")} />
      <ellipse cx="520" cy="500" rx="230" ry="20" fill="#000" opacity=".45" filter={u("soft")} />

      {/* Laptop with slides */}
      <motion.g {...v(settle(0.1))}>
        <rect x="80" y="116" width="324" height="210" rx="14" fill="#0f0b12" />
        <rect x="80" y="116" width="324" height="210" rx="14" fill="none" stroke="#fff" strokeOpacity=".12" />
        <rect x="92" y="128" width="300" height="186" rx="5" fill={u("slide")} />
        <g clipPath={u("display")}>
          {/* Slide 1: system architecture */}
          <motion.g {...(animate ? { variants: slideA } : { opacity: 0 })}>
            <rect x="110" y="144" width="120" height="9" rx="4.5" fill="#fff" opacity=".9" />
            <rect x="110" y="159" width="70" height="5" rx="2.5" fill="#fff" opacity=".4" />
            {[[112, 196], [200, 196], [288, 196]].map(([x, y], i) => <rect key={i} x={x} y={y} width="68" height="40" rx="7" fill="none" stroke={i === 1 ? C.ember : "#fff"} strokeOpacity={i === 1 ? 1 : 0.7} strokeWidth="2" />)}
            <path d="M180 216 H198 M268 216 H286" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
            <path d="M194 212 l4 4 -4 4 M282 212 l4 4 -4 4" stroke="#fff" strokeOpacity=".7" strokeWidth="2" fill="none" />
            <ellipse cx="234" cy="268" rx="20" ry="6" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" /><path d="M214 268 v20 a20 6 0 0 0 40 0 v-20" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
            <path d="M234 236 V260" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeDasharray="3 4" />
          </motion.g>
          {/* Slide 2: results */}
          <motion.g {...(animate ? { variants: slideB } : {})}>
            <rect x="110" y="144" width="96" height="9" rx="4.5" fill="#fff" opacity=".9" />
            <rect x="110" y="159" width="60" height="5" rx="2.5" fill="#fff" opacity=".4" />
            <path d="M118 290 V182 M118 290 H262" stroke="#fff" strokeOpacity=".45" strokeWidth="1.5" />
            {[54, 78, 62, 92].map((h, i) => <rect key={i} x={132 + i * 30} y={290 - h} width="18" height={h} rx="3" fill={i === 3 ? C.ember : "#fff"} opacity={i === 3 ? 1 : 0.55} />)}
            <path d="M286 270 q 30 -70 80 -84" stroke={C.ember} strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <circle cx="366" cy="186" r="4.5" fill={C.ember} />
            {[0, 1, 2].map((i) => <rect key={i} x="286" y={206 + i * 14} width={60 - i * 12} height="5" rx="2.5" fill="#fff" opacity=".45" />)}
          </motion.g>
          {/* slide counter */}
          {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={220 + i * 12} cy="304" r="2.6" fill="#fff" opacity={i === 1 ? 0.95 : 0.3} />)}
        </g>
        <path d="M40 326 H444 L426 342 H58Z" fill="#3b3039" />
        <rect x="212" y="326" width="60" height="4" rx="2" fill="#1b151a" opacity=".6" />
      </motion.g>

      {/* Annotated flowchart sheet, back right */}
      <motion.g {...v(settle(0.35, 14))}>
        <g transform="rotate(7 600 270)">
          <rect x="470" y="196" width="246" height="168" rx="6" fill={C.paper} />
          {[[500, 222], [600, 222], [550, 292]].map(([x, y], i) => <rect key={i} x={x} y={y} width="74" height="34" rx="6" fill="none" stroke="#4b4153" strokeWidth="2" />)}
          <path d="M574 239 H598 M537 256 L560 290 M637 256 L612 290" stroke="#4b4153" strokeWidth="2" fill="none" />
          {[[510, 234, 40], [610, 234, 44], [560, 304, 38]].map(([x, y, w], i) => <rect key={i} x={x} y={y} width={w} height="5" rx="2.5" fill="#bfb2a3" />)}
          <motion.path d="M540 280 c 40 -10 70 6 80 30 s -30 42 -70 30 s -40 -40 -10 -60" fill="none" stroke={C.red} strokeWidth="2.4" strokeLinecap="round" {...v(draw(1.4, 0.9))} />
          <motion.path d="M640 306 q 20 -16 40 -10 m -8 -8 l 9 8 -11 5" fill="none" stroke={C.red} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...v(draw(2.1, 0.5))} />
        </g>
      </motion.g>

      {/* Open project report, front */}
      <motion.g {...v(settle(0.5))}>
        <g transform="rotate(-4 470 460)">
          <path d="M300 392 L466 380 L466 556 L296 566Z" fill={u("pageL")} />
          <path d="M466 380 L640 394 L646 570 L466 556Z" fill={u("pageR")} />
          <path d="M466 380 V556" stroke="#cdbca7" strokeWidth="2" />
          {/* left page: a figure and text */}
          <g transform="skewY(-4) translate(0 30)">
            <rect x="318" y="384" width="126" height="64" rx="4" fill="#f2e8db" />
            {[22, 34, 28, 44, 38].map((h, i) => <rect key={i} x={328 + i * 22} y={440 - h} width="14" height={h} rx="2" fill={i === 3 ? C.violet : "#c7b8a6"} />)}
            {reportLines(318, 460, 6, 124)}
          </g>
          {/* right page: text with the guide's annotations */}
          <g transform="skewY(4) translate(0 -34)">
            {reportLines(484, 428, 10, 136)}
            <motion.path d="M478 451 c 30 -8 120 -8 150 2 c 6 8 -2 12 -16 12 c -40 2 -100 2 -132 -2 c -8 -4 -8 -10 -2 -12" fill="none" stroke={C.red} strokeWidth="2.2" strokeLinecap="round" {...v(draw(1.0, 0.8))} />
            <motion.path d="M630 480 q 10 6 4 16 q -6 8 2 14" fill="none" stroke={C.red} strokeWidth="2" strokeLinecap="round" {...v(draw(1.6, 0.4))} />
            <motion.path d="M484 516 l 6 6 12 -14" fill="none" stroke={C.moss} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" {...v(draw(2.3, 0.35))} />
          </g>
        </g>
      </motion.g>

      {/* Checklist notebook, front left */}
      <motion.g {...v(settle(0.65))}>
        <g transform="rotate(-10 170 500)">
          <rect x="80" y="420" width="180" height="150" rx="10" fill="#f4ebdf" />
          {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={96 + i * 19} cy="424" r="4" fill="none" stroke="#8d7f73" strokeWidth="2" />)}
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x="100" y={446 + i * 28} width="16" height="16" rx="4" fill="#fff" stroke="#b4a593" strokeWidth="1.5" />
              <rect x="126" y={452 + i * 28} width={[96, 78, 104, 66][i]} height="5" rx="2.5" fill="#c9bba9" />
              {i < 3 && <motion.path d={`M103 ${454 + i * 28} l4 4 7 -9`} fill="none" stroke={C.violet} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" {...v(tick(i))} />}
            </g>
          ))}
        </g>
      </motion.g>

      {/* Sticky notes */}
      <g transform="rotate(-6 470 300)"><rect x="430" y="262" width="74" height="70" rx="4" fill="#f6d9c4" /><path d="M442 284 q 14 -6 28 0 t 24 0 M442 300 q 14 -6 28 0" stroke="#b25d2c" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" /></g>
      <g transform="rotate(8 708 430)"><rect x="672" y="398" width="70" height="66" rx="4" fill="#e6d6ef" /><path d="M684 420 q 12 -6 24 0 t 22 0 M684 436 q 12 -6 24 0" stroke={C.violet} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" /></g>

      {/* Coffee */}
      <g><ellipse cx="724" cy="548" rx="34" ry="9" fill="#000" opacity=".35" /><path d="M696 500 h56 l-6 46 a 22 6 0 0 1 -44 0z" fill="#efe4d6" /><ellipse cx="724" cy="500" rx="28" ry="7" fill="#5b3a2c" /><path d="M752 510 q 18 2 14 18 q -4 12 -18 8" fill="none" stroke="#efe4d6" strokeWidth="5" /></g>

      {/* Pen */}
      <motion.g {...v(settle(0.9, 10))}><g transform="rotate(32 300 520)"><rect x="250" y="514" width="128" height="10" rx="5" fill={C.plum} /><rect x="250" y="514" width="34" height="10" rx="5" fill="#c9a8e6" /><path d="M378 514 l18 5 -18 5z" fill="#d8c3a5" /><rect x="330" y="511" width="30" height="3" rx="1.5" fill="#d8c3a5" /></g></motion.g>
    </motion.svg>
  );
}
