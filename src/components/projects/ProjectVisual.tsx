import type { Visual } from "@/lib/catalogue";
import { trackOf } from "@/lib/catalogue";

/**
 * Original, deterministic SVG illustrations for catalogue projects (no external assets, no fake screenshots).
 * The motif comes from the project's subject (scripts/build-catalogue-dataset.mjs → visual), the colour from
 * its domain, and the composition from a hash of the slug so neighbouring cards never look identical.
 * Stored in the database as project_media rows of kind ILLUSTRATION ("illustration:<motif>/<variant>").
 */
type Props = { slug: string; domain: string; visual: Visual; title?: string; className?: string; tone?: "light" | "dark" };

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

export default function ProjectVisual({ slug, domain, visual, title, className = "", tone = "light" }: Props) {
  const t = trackOf(domain);
  const r = rng(slug);
  const dark = tone === "dark";
  const c = { bg: dark ? "#141017" : t.soft, line: dark ? "rgba(255,255,255,.14)" : "rgba(25,19,31,.10)", ink: dark ? "#f5f2ed" : "#19131f", main: t.color, accent: "#e0854a", panel: dark ? "#1d1722" : "#fffdfa", mute: dark ? "rgba(255,255,255,.32)" : "rgba(25,19,31,.22)" };
  const motif = MOTIFS[visual.motif] ?? MOTIFS.code;
  return (
    <svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`}
      role={title ? "img" : undefined} aria-label={title ? `Illustration: ${title}` : undefined} aria-hidden={title ? undefined : true}>
      <rect width="400" height="250" fill={c.bg} />
      <g stroke={c.line} strokeWidth="1">{Array.from({ length: 11 }, (_, i) => <line key={`v${i}`} x1={i * 40} y1="0" x2={i * 40} y2="250" />)}{Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1="0" y1={i * 40 + 5} x2="400" y2={i * 40 + 5} />)}</g>
      <circle cx={60 + r() * 280} cy={40 + r() * 170} r={70 + r() * 40} fill={c.main} opacity={dark ? 0.16 : 0.08} />
      {motif(visual.variant, c, r)}
    </svg>
  );
}

type C = { bg: string; line: string; ink: string; main: string; accent: string; panel: string; mute: string };
type Draw = (variant: string, c: C, r: () => number) => React.ReactNode;
const sw = { strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const board: Draw = (v, c, r) => {
  const pins = Array.from({ length: 8 }, (_, i) => i);
  const traces = Array.from({ length: 6 }, (_, i) => {
    const y = 70 + i * 22 + Math.round(r() * 6);
    const x2 = 60 + Math.round(r() * 40);
    return `M200 ${y} H${260 + Math.round(r() * 40)} V${y + (r() > 0.5 ? 18 : -18)} H${340 - Math.round(r() * 20)} M180 ${y} H${x2 + 40} V${y + (r() > 0.5 ? 14 : -14)} H${x2}`;
  });
  const glyph = {
    leaf: <path d="M318 182c-26 0-40-18-40-40 22 0 40 14 40 40zm0 0c0-24 12-40 34-44 0 26-14 44-34 44zm0 0v26" fill="none" stroke={c.main} strokeWidth="3" {...sw} />,
    home: <path d="M290 196v-34l28-22 28 22v34h-56zm20 0v-18h16v18" fill="none" stroke={c.main} strokeWidth="3" {...sw} />,
    pulse: <path d="M272 176h20l8-20 12 40 10-28 6 8h22" fill="none" stroke={c.accent} strokeWidth="3" {...sw} />,
  }[v as "leaf" | "home" | "pulse"];
  const header = v === "rpi" || v === "arduino";
  return (
    <g>
      <rect x="40" y="38" width="320" height="176" rx="18" fill={c.panel} stroke={c.main} strokeWidth="2.5" />
      {header && <g fill={c.ink} opacity=".75">{Array.from({ length: 20 }, (_, i) => <rect key={i} x={70 + i * 12} y="50" width="6" height="6" rx="1" />)}{v === "rpi" && Array.from({ length: 20 }, (_, i) => <rect key={`b${i}`} x={70 + i * 12} y="60" width="6" height="6" rx="1" />)}</g>}
      <g fill="none" stroke={c.main} strokeWidth="2" opacity=".7">{traces.map((d, i) => <path key={i} d={d} {...sw} />)}</g>
      <rect x="160" y="92" width="72" height="72" rx="8" fill={c.ink} />
      <g fill={c.mute}>{pins.map((i) => <rect key={`t${i}`} x={166 + i * 8} y="84" width="4" height="8" />)}{pins.map((i) => <rect key={`b${i}`} x={166 + i * 8} y="164" width="4" height="8" />)}</g>
      <rect x="176" y="108" width="40" height="40" rx="4" fill={c.main} opacity=".9" />
      {v === "esp" && <path d="M250 70h70v10h-60v10h60v10h-60" fill="none" stroke={c.accent} strokeWidth="2.5" {...sw} />}
      {[0, 1, 2].map((i) => <circle key={i} cx={70 + i * 18} cy={196} r="5" fill={i === Math.floor(r() * 3) ? c.accent : c.mute} />)}
      <g stroke={c.main} strokeWidth="2.5" fill="none" opacity=".85" {...sw}><path d="M330 92a20 20 0 0 1 20 20" /><path d="M330 78a34 34 0 0 1 34 34" /><circle cx="332" cy="110" r="3" fill={c.main} /></g>
      {glyph}
    </g>
  );
};

const phone: Draw = (v, c, r) => {
  const screen = {
    safety: <g><circle cx="200" cy="112" r="30" fill={c.accent} /><text x="200" y="118" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff" fontFamily="system-ui">SOS</text><path d="M200 168c-8-10-12-16-12-22a12 12 0 0 1 24 0c0 6-4 12-12 22z" fill={c.main} /><rect x="172" y="186" width="56" height="8" rx="4" fill={c.mute} /></g>,
    health: <g><path d="M200 130c-24-16-30-30-20-40 7-7 16-4 20 4 4-8 13-11 20-4 10 10 4 24-20 40z" fill={c.accent} /><path d="M164 168h14l6-12 8 22 8-16 6 6h30" fill="none" stroke={c.main} strokeWidth="3" {...sw} /></g>,
    chat: <g>{[0, 1, 2].map((i) => <rect key={i} x={i % 2 ? 196 : 164} y={82 + i * 34} width={44 + r() * 20} height="24" rx="12" fill={i % 2 ? c.main : c.mute} />)}</g>,
    shop: <g>{[0, 1, 2, 3].map((i) => <rect key={i} x={166 + (i % 2) * 36} y={84 + Math.floor(i / 2) * 50} width="30" height="42" rx="6" fill={i === 1 ? c.accent : c.mute} />)}</g>,
    map: <g><path d="M164 90l20 10 32-12 20 10v80l-20-10-32 12-20-10z" fill="none" stroke={c.mute} strokeWidth="2" /><path d="M182 150 Q200 120 222 132" fill="none" stroke={c.main} strokeWidth="3" strokeDasharray="4 5" /><path d="M222 140c-7-9-10-14-10-19a10 10 0 0 1 20 0c0 5-3 10-10 19z" fill={c.accent} /></g>,
    dashboard: <g>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={168 + i * 14} y={160 - (20 + r() * 50)} width="9" height={20 + r() * 50} rx="3" fill={i === 3 ? c.accent : c.main} opacity={i === 3 ? 1 : 0.75} />)}<rect x="166" y="172" width="68" height="6" rx="3" fill={c.mute} /><rect x="166" y="184" width="44" height="6" rx="3" fill={c.mute} /></g>,
  }[v as "safety"] ?? null;
  return (
    <g>
      <rect x="148" y="40" width="104" height="182" rx="18" fill={c.ink} />
      <rect x="155" y="58" width="90" height="148" rx="8" fill={c.panel} />
      <rect x="185" y="47" width="30" height="5" rx="2.5" fill={c.mute} />
      {screen}
      <g stroke={c.main} strokeWidth="2" opacity=".55" fill="none" {...sw}><path d="M96 92h30" /><path d="M84 112h42" /><path d="M100 132h26" /><path d="M274 150h34" /><path d="M274 170h48" /></g>
    </g>
  );
};

const robot: Draw = (v, c) => {
  if (v === "drone") return (
    <g fill="none" stroke={c.ink} strokeWidth="4" {...sw}>
      <path d="M140 90l60 35 60-35M140 160l60-35 60 35" /><rect x="180" y="112" width="40" height="26" rx="8" fill={c.main} stroke="none" />
      {[[140, 90], [260, 90], [140, 160], [260, 160]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="5" fill={c.ink} /><ellipse cx={x} cy={y} rx="34" ry="7" stroke={c.mute} /></g>)}
      <circle cx="200" cy="150" r="5" fill={c.accent} stroke="none" />
    </g>
  );
  if (v === "arm") return (
    <g {...sw}>
      <rect x="140" y="196" width="80" height="16" rx="6" fill={c.ink} />
      <path d="M180 196V150l50-48 44 22" fill="none" stroke={c.main} strokeWidth="16" />
      {[[180, 150], [230, 102]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill={c.ink} />)}
      <path d="M274 124l18-8M274 124l14 14" stroke={c.ink} strokeWidth="6" fill="none" />
      <circle cx="300" cy="150" r="9" fill={c.accent} />
    </g>
  );
  return (
    <g {...sw}>
      <rect x="130" y="96" width="140" height="64" rx="14" fill={c.main} />
      <rect x="150" y="110" width="44" height="22" rx="6" fill={c.panel} /><circle cx="236" cy="121" r="9" fill={c.accent} />
      {[156, 244].map((x) => <g key={x}><circle cx={x} cy="176" r="22" fill={c.ink} /><circle cx={x} cy="176" r="8" fill={c.mute} /></g>)}
      <path d="M200 96V72" stroke={c.ink} strokeWidth="4" /><circle cx="200" cy="68" r="6" fill={c.ink} />
      <path d="M272 110c18 0 30 12 30 28" fill="none" stroke={c.main} strokeWidth="2.5" strokeDasharray="3 6" />
    </g>
  );
};

const vision: Draw = (v, c, r) => {
  const subject = v === "fruit"
    ? <g><path d="M200 196c-38 0-52-34-44-60 6-20 26-26 44-16 18-10 38-4 44 16 8 26-6 60-44 60z" fill={c.accent} /><path d="M200 120c0-14 6-22 18-26" fill="none" stroke={c.ink} strokeWidth="3" {...sw} />{[0, 1, 2].map((i) => <circle key={i} cx={176 + r() * 40} cy={150 + r() * 30} r={4 + r() * 4} fill={c.ink} opacity=".55" />)}</g>
    : v === "face"
      ? <g fill="none" stroke={c.ink} strokeWidth="3" {...sw}><ellipse cx="200" cy="138" rx="40" ry="50" /><circle cx="186" cy="128" r="3" fill={c.ink} /><circle cx="214" cy="128" r="3" fill={c.ink} /><path d="M188 160q12 8 24 0" /><g fill={c.accent} stroke="none">{[[176, 112], [224, 112], [200, 146], [180, 170], [220, 170]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" />)}</g></g>
      : <g><path d="M100 196l60-60 40 40 30-30 70 50z" fill={c.main} opacity=".55" /><circle cx="272" cy="92" r="14" fill={c.accent} /></g>;
  const [x, y, w, h] = v === "fruit" ? [148, 104, 104, 100] : v === "face" ? [152, 80, 96, 116] : [140, 110, 90, 86];
  return (
    <g>
      <rect x="80" y="50" width="240" height="160" rx="12" fill={c.panel} stroke={c.ink} strokeWidth="2" />
      {subject}
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={c.main} strokeWidth="3" />
      <rect x={x} y={y - 20} width="56" height="20" fill={c.main} />
      <text x={x + 6} y={y - 6} fontSize="11" fontWeight="600" fill="#fff" fontFamily="ui-monospace, monospace">{v === "fruit" ? "fruit" : v === "face" ? "face" : "object"}</text>
      {[[88, 58], [312, 58], [88, 202], [312, 202]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="2.5" fill={c.ink} />)}
    </g>
  );
};

const chart: Draw = (v, c, r) => {
  const pts = Array.from({ length: 12 }, (_, i) => [70 + i * 24, 160 - (i * 5 + r() * 40)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return (
    <g>
      <rect x="54" y="46" width="292" height="164" rx="12" fill={c.panel} />
      <g stroke={c.line}>{[0, 1, 2, 3].map((i) => <line key={i} x1="66" x2="334" y1={70 + i * 36} y2={70 + i * 36} />)}</g>
      {v === "candles"
        ? pts.map(([x, y], i) => { const up = i === 0 || y < pts[i - 1][1]; const h = 10 + r() * 22; return <g key={i}><line x1={x} x2={x} y1={y - h} y2={y + h} stroke={c.ink} strokeWidth="1.5" /><rect x={x - 5} y={y - h / 2} width="10" height={h} rx="2" fill={up ? c.main : c.accent} /></g>; })
        : <><path d={`${line} L334 196 L70 196 Z`} fill={c.main} opacity=".12" /><path d={line} fill="none" stroke={c.main} strokeWidth="3" {...sw} /><path d={pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y + 18 + r() * 10}`).join(" ")} fill="none" stroke={c.accent} strokeWidth="2" strokeDasharray="5 5" {...sw} /></>}
    </g>
  );
};

const voice: Draw = (_v, c, r) => (
  <g {...sw}>
    {Array.from({ length: 26 }, (_, i) => { const h = 8 + Math.abs(Math.sin(i / 3 + r())) * 70 * (1 - Math.abs(i - 13) / 16); return <rect key={i} x={70 + i * 10.5} y={128 - h / 2} width="5" height={h} rx="2.5" fill={i % 7 === 3 ? c.accent : c.main} />; })}
    <rect x="186" y="170" width="28" height="40" rx="14" fill={c.ink} /><path d="M176 196a24 24 0 0 0 48 0M200 220v12" fill="none" stroke={c.ink} strokeWidth="3" />
  </g>
);

const neural: Draw = (v, c, r) => {
  const layers = [3, 5, 5, 2].map((n, li) => Array.from({ length: n }, (_, i) => [90 + li * 74, 125 + (i - (n - 1) / 2) * 34]));
  return (
    <g>
      <g stroke={c.main} strokeWidth="1.2" opacity=".45">{layers.slice(0, -1).flatMap((l, li) => l.flatMap(([x1, y1], a) => layers[li + 1].map(([x2, y2], b) => <line key={`${li}-${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} />)))}</g>
      {layers.flatMap((l, li) => l.map(([x, y], i) => <circle key={`${li}-${i}`} cx={x} cy={y} r="10" fill={li === 3 && i === 0 ? c.accent : li === 0 ? c.ink : c.panel} stroke={c.main} strokeWidth="2.5" />))}
      {v === "text" && <g><rect x="250" y="44" width="110" height="36" rx="14" fill={c.ink} /><g fill={c.panel}>{[0, 1, 2].map((i) => <rect key={i} x={262 + i * 28} y="58" width={14 + r() * 8} height="8" rx="4" />)}</g></g>}
    </g>
  );
};

const code: Draw = (v, c, r) => (
  <g>
    <rect x="60" y="44" width="280" height="170" rx="12" fill={c.ink} />
    <g fill={c.mute}>{[0, 1, 2].map((i) => <circle key={i} cx={78 + i * 14} cy="60" r="4" />)}</g>
    {v === "browser"
      ? <g><rect x="120" y="54" width="200" height="12" rx="6" fill="rgba(255,255,255,.12)" /><rect x="72" y="80" width="256" height="40" rx="6" fill={c.main} /><g fill="rgba(255,255,255,.18)">{[0, 1, 2].map((i) => <rect key={i} x={72 + i * 88} y="130" width="80" height="70" rx="6" />)}</g></g>
      : <g>{Array.from({ length: 9 }, (_, i) => { const indent = [0, 1, 1, 2, 2, 1, 0, 1, 0][i] * 16; return <rect key={i} x={84 + indent} y={82 + i * 14} width={40 + r() * 140 - indent} height="7" rx="3.5" fill={i % 3 === 1 ? c.main : i % 4 === 2 ? c.accent : "rgba(255,255,255,.28)"} />; })}</g>}
  </g>
);

const shield: Draw = (_v, c) => (
  <g {...sw}>
    <path d="M200 44l70 24v54c0 44-30 72-70 86-40-14-70-42-70-86V68z" fill={c.main} />
    <rect x="178" y="118" width="44" height="36" rx="6" fill={c.panel} /><path d="M186 118v-10a14 14 0 0 1 28 0v10" fill="none" stroke={c.panel} strokeWidth="5" />
    <circle cx="200" cy="134" r="5" fill={c.accent} />
  </g>
);

const chain: Draw = (_v, c) => (
  <g {...sw}>{[0, 1, 2].map((i) => <g key={i}><rect x={74 + i * 92} y="96" width="68" height="58" rx="10" fill={i === 1 ? c.main : c.panel} stroke={c.ink} strokeWidth="2.5" /><g fill={i === 1 ? c.panel : c.mute}><rect x={86 + i * 92} y="110" width="44" height="6" rx="3" /><rect x={86 + i * 92} y="124" width="30" height="6" rx="3" /></g>{i < 2 && <path d={`M${142 + i * 92} 125h24`} stroke={c.accent} strokeWidth="4" />}</g>)}</g>
);

const game: Draw = (_v, c, r) => (
  <g>{Array.from({ length: 8 }, (_, y) => Array.from({ length: 12 }, (_, x) => r() > 0.72 ? <rect key={`${x}-${y}`} x={80 + x * 20} y={46 + y * 20} width="18" height="18" rx="3" fill={(x + y) % 5 === 0 ? c.accent : c.main} opacity={0.35 + r() * 0.6} /> : null))}<rect x="186" y="140" width="28" height="28" rx="6" fill={c.ink} /></g>
);

const MOTIFS: Record<string, Draw> = { board, phone, robot, vision, chart, voice, neural, code, shield, chain, game };
