import { useId } from "react";
import { trackOf } from "@/lib/catalogue";

/**
 * Original, deterministic SVG illustrations for a project's track.
 * They are illustrations of the *kind* of system (phone app, neural network, circuit, web app,
 * script, chain of blocks) — never presented as screenshots of a specific build. Each project
 * gets a stable variation seeded from its slug.
 */

function seed(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
}

type Props = { slug: string; category?: string; className?: string; label?: string };

export default function ProjectArt({ slug, category, className = "", label }: Props) {
  const t = trackOf(category);
  const r = seed(slug);
  const ink = "#241d2b";
  const c = t.color;
  const pid = `g${useId().replace(/:/g, "")}`;
  // Per-project composition: offset, tilt, scale and an orbit ring placed by the slug seed.
  const dx = Math.round((r() - 0.5) * 120);
  const rot = Math.round((r() - 0.5) * 12);
  const scale = (0.88 + r() * 0.2).toFixed(2);
  const ring = { x: Math.round(40 + r() * 320), y: Math.round(30 + r() * 200), r: Math.round(50 + r() * 60) };
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: t.soft }}>
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" {...(label === "" ? { "aria-hidden": true } : { role: "img", "aria-label": label ?? `Illustration representing a ${t.label} project` })}>
        <defs>
          <pattern id={pid} width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill={c} opacity=".18" /></pattern>
        </defs>
        <rect width="400" height="260" fill={`url(#${pid})`} />
        <circle cx={ring.x} cy={ring.y} r={ring.r} fill="none" stroke={c} strokeOpacity=".22" strokeWidth="1.5" strokeDasharray="4 6" />
        <circle cx={ring.x} cy={ring.y} r={ring.r * 0.45} fill={c} opacity=".08" />
        <g transform={`translate(${200 + dx} 130) rotate(${rot}) scale(${scale}) translate(-200 -130)`}>
          {t.key === "android" && <Phone k={slug} c={c} ink={ink} />}
          {t.key === "ai-ml" && <Neural k={slug} c={c} ink={ink} />}
          {t.key === "iot" && <Circuit k={slug} c={c} ink={ink} />}
          {t.key === "web" && <Browser k={slug} c={c} ink={ink} />}
          {t.key === "python" && <Terminal k={slug} c={c} ink={ink} />}
          {t.key === "blockchain" && <Chain k={slug} c={c} ink={ink} />}
          {t.key === "other" && <Circuit k={slug} c={c} ink={ink} />}
        </g>
      </svg>
    </div>
  );
}

/** Each motif derives its own generator from the slug, so rendering stays pure (safe under Strict Mode double renders). */
type P = { k: string; c: string; ink: string };

function Phone({ k, c, ink }: P) {
  const r = seed(`${k}:Phone`);
  const rows = 3 + Math.floor(r() * 2);
  const accent = 40 + Math.floor(r() * 40);
  return (
    <g>
      <circle cx={300 + r() * 40} cy={70} r={46} fill={c} opacity=".14" />
      <rect x="148" y="22" width="104" height="216" rx="18" fill={ink} />
      <rect x="155" y="30" width="90" height="200" rx="12" fill="#fffcf7" />
      <rect x="185" y="36" width="30" height="4" rx="2" fill="#d9cfd8" />
      <rect x="165" y="52" width="70" height={accent} rx="8" fill={c} opacity=".9" />
      <circle cx="200" cy={52 + accent / 2} r="9" fill="#fffcf7" />
      {Array.from({ length: rows }).map((_, i) => (
        <g key={i}>
          <rect x="165" y={62 + accent + i * 26} width="14" height="14" rx="4" fill={c} opacity=".35" />
          <rect x="185" y={64 + accent + i * 26} width={30 + r() * 20} height="4" rx="2" fill={ink} opacity=".55" />
          <rect x="185" y={72 + accent + i * 26} width={20 + r() * 20} height="3" rx="1.5" fill={ink} opacity=".25" />
        </g>
      ))}
      <rect x="60" y={150 + r() * 30} width="70" height="40" rx="10" fill="#fffcf7" stroke={ink} strokeOpacity=".12" />
      <circle cx="78" cy={170 + r() * 4} r="7" fill={c} />
      <rect x="92" y="165" width="28" height="4" rx="2" fill={ink} opacity=".4" />
    </g>
  );
}

function Neural({ k, c, ink }: P) {
  const r = seed(`${k}:Neural`);
  const layers = [3 + Math.floor(r() * 2), 5, 4 + Math.floor(r() * 2), 2];
  const xs = [80, 165, 250, 330];
  const pts = layers.map((n, li) => Array.from({ length: n }).map((_, i) => ({ x: xs[li], y: 130 + (i - (n - 1) / 2) * 38 })));
  return (
    <g>
      {pts.slice(0, -1).map((layer, li) => layer.flatMap((a, ai) => pts[li + 1].map((b, bi) => (
        <line key={`${li}-${ai}-${bi}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={(ai + bi) % 3 === 0 ? c : ink} strokeOpacity={(ai + bi) % 3 === 0 ? 0.55 : 0.12} strokeWidth="1.4" />
      ))))}
      {pts.map((layer, li) => layer.map((p, i) => (
        <circle key={`${li}-${i}`} cx={p.x} cy={p.y} r={li === 3 ? 11 : 8} fill={li === 3 && i === 0 ? c : "#fffcf7"} stroke={li === 3 ? c : ink} strokeWidth="2" strokeOpacity={li === 3 ? 1 : 0.5} />
      )))}
    </g>
  );
}

function Circuit({ k, c, ink }: P) {
  const r = seed(`${k}:Circuit`);
  const pins = 6;
  const traces = Array.from({ length: 6 }).map((_, i) => {
    const y = 60 + i * 28;
    const bend = 40 + r() * 60;
    return i % 2 === 0 ? `M140 ${y} H${140 - bend} V${y - 20 + r() * 40} H20` : `M260 ${y} H${260 + bend} V${y - 20 + r() * 40} H380`;
  });
  return (
    <g>
      <rect x="10" y="20" width="380" height="220" rx="14" fill={c} opacity=".1" />
      {traces.map((d, i) => <path key={i} d={d} fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".75" />)}
      {traces.map((_, i) => <circle key={`v${i}`} cx={i % 2 === 0 ? 20 : 380} cy={60 + i * 28} r="5" fill="#fffcf7" stroke={c} strokeWidth="2.5" />)}
      <rect x="140" y="50" width="120" height="150" rx="10" fill={ink} />
      {Array.from({ length: pins }).map((_, i) => (
        <g key={i}><rect x="128" y={62 + i * 22} width="12" height="6" rx="1" fill="#cdbacb" /><rect x="260" y={62 + i * 22} width="12" height="6" rx="1" fill="#cdbacb" /></g>
      ))}
      <circle cx="160" cy="70" r="5" fill={c} />
      <rect x="160" y="130" width="80" height="6" rx="3" fill="#fffcf7" opacity=".25" />
      <rect x="160" y="144" width="54" height="6" rx="3" fill="#fffcf7" opacity=".15" />
      <circle cx={300 + r() * 50} cy="215" r="12" fill="#e7b943" opacity=".9" />
    </g>
  );
}

function Browser({ k, c, ink }: P) {
  const r = seed(`${k}:Browser`);
  const cols = 2 + Math.floor(r() * 2);
  return (
    <g>
      <rect x="40" y="28" width="320" height="204" rx="14" fill="#fffcf7" stroke={ink} strokeOpacity=".15" />
      <rect x="40" y="28" width="320" height="28" rx="14" fill={ink} />
      <rect x="40" y="44" width="320" height="12" fill={ink} />
      {[60, 76, 92].map((x) => <circle key={x} cx={x} cy="42" r="4.5" fill="#fffcf7" opacity=".5" />)}
      <rect x="120" y="36" width="160" height="12" rx="6" fill="#fffcf7" opacity=".18" />
      <rect x="60" y="72" width={120 + r() * 60} height="12" rx="4" fill={ink} opacity=".8" />
      <rect x="60" y="92" width="160" height="6" rx="3" fill={ink} opacity=".25" />
      <rect x="60" y="106" width="72" height="22" rx="7" fill={c} />
      {Array.from({ length: cols }).map((_, i) => {
        const w = (280 - (cols - 1) * 12) / cols;
        return (
          <g key={i}>
            <rect x={60 + i * (w + 12)} y="142" width={w} height="70" rx="9" fill={c} opacity={0.12 + i * 0.06} />
            <rect x={70 + i * (w + 12)} y="190" width={w * 0.6} height="5" rx="2.5" fill={ink} opacity=".45" />
          </g>
        );
      })}
    </g>
  );
}

function Terminal({ k, c, ink }: P) {
  const r = seed(`${k}:Terminal`);
  const lines = 5;
  return (
    <g>
      <rect x="50" y="30" width="300" height="200" rx="14" fill={ink} />
      {[70, 86, 102].map((x) => <circle key={x} cx={x} cy="48" r="4.5" fill="#fffcf7" opacity=".3" />)}
      {Array.from({ length: lines }).map((_, i) => (
        <g key={i} transform={`translate(0 ${76 + i * 26})`}>
          <text x="70" y="8" fontFamily="monospace" fontSize="15" fontWeight="700" fill={c}>{i === lines - 1 ? "_" : "›"}</text>
          {i < lines - 1 && <rect x="88" y="0" width={60 + r() * 150} height="7" rx="3.5" fill="#fffcf7" opacity={i % 2 ? 0.35 : 0.65} />}
          {i < lines - 1 && r() > 0.5 && <rect x="260" y="0" width={30 + r() * 30} height="7" rx="3.5" fill={c} opacity=".8" />}
        </g>
      ))}
      <circle cx={330} cy={210} r="26" fill={c} opacity=".25" />
    </g>
  );
}

function Chain({ k, c, ink }: P) {
  const r = seed(`${k}:Chain`);
  const n = 4;
  return (
    <g>
      {Array.from({ length: n }).map((_, i) => {
        const x = 30 + i * 92;
        const y = 90 + (i % 2) * 24 + r() * 10;
        return (
          <g key={i}>
            {i < n - 1 && <path d={`M${x + 70} ${y + 35} C ${x + 85} ${y + 35}, ${x + 80} ${y + 50 + (i % 2 ? -24 : 24)}, ${x + 92} ${y + 35 + (i % 2 ? -24 : 24)}`} stroke={c} strokeWidth="4" fill="none" strokeLinecap="round" />}
            <rect x={x} y={y} width="70" height="70" rx="12" fill={i === n - 1 ? c : "#fffcf7"} stroke={ink} strokeOpacity=".25" strokeWidth="2" />
            <rect x={x + 12} y={y + 16} width="46" height="6" rx="3" fill={i === n - 1 ? "#fffcf7" : ink} opacity=".5" />
            <rect x={x + 12} y={y + 30} width="30" height="6" rx="3" fill={i === n - 1 ? "#fffcf7" : ink} opacity=".3" />
            <rect x={x + 12} y={y + 46} width="20" height="10" rx="3" fill="#e7b943" />
          </g>
        );
      })}
    </g>
  );
}
