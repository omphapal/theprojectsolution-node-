"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor, RoundedBox } from "@react-three/drei";
import { Color, Group, InstancedMesh, Object3D, Quaternion, Vector3 } from "three";

/**
 * Hero object: a procedurally routed circuit board. Copper traces fan out from a liquid-glass
 * processor; ember "data pulses" travel along them — hardware and software in one image.
 * Everything is generated (no model download). Traces, pads and pulses are instanced (3 draw calls).
 * Rendering stops while the canvas is offscreen; the parent only mounts this on capable desktops.
 */

type Path = Vector3[];

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

/** Fan-out routing: from each processor pin go out, turn 45°, then run out to a pad. Never crossing. */
function route(): Path[] {
  const r = rng(7);
  const paths: Path[] = [];
  const half = 0.62, y = 0.071;
  const sides: { out: Vector3; along: Vector3; limit: number }[] = [
    { out: new Vector3(1, 0, 0), along: new Vector3(0, 0, 1), limit: 2.45 },
    { out: new Vector3(-1, 0, 0), along: new Vector3(0, 0, 1), limit: 2.45 },
    { out: new Vector3(0, 0, 1), along: new Vector3(1, 0, 0), limit: 1.5 },
    { out: new Vector3(0, 0, -1), along: new Vector3(1, 0, 0), limit: 1.5 },
  ];
  for (const s of sides) {
    const pins = s.limit > 2 ? 7 : 9;
    for (let i = 0; i < pins; i++) {
      const off = (i / (pins - 1) - 0.5) * 0.9; // pin position along the edge
      const start = s.out.clone().multiplyScalar(half).add(s.along.clone().multiplyScalar(off)).setY(y);
      const a = start.clone().add(s.out.clone().multiplyScalar(0.16));
      const spread = off * (s.limit > 2 ? 1.25 : 1.9);
      const b = a.clone().add(s.out.clone().multiplyScalar(Math.abs(spread))).add(s.along.clone().multiplyScalar(spread));
      const len = 0.35 + r() * (s.limit - half - 0.55 - Math.abs(spread));
      const c = b.clone().add(s.out.clone().multiplyScalar(Math.max(0.2, len)));
      paths.push([start, a, b, c]);
    }
  }
  // Two long bus lines along the board edges, like a memory/peripheral bus.
  for (const z of [-1.42, 1.42]) for (const dz of [0, 0.09, 0.18]) {
    const zz = z + (z < 0 ? dz : -dz);
    paths.push([new Vector3(-2.35, y, zz), new Vector3(2.35, y, zz)]);
  }
  return paths;
}

const lengthOf = (p: Path) => p.slice(1).reduce((sum, v, i) => sum + v.distanceTo(p[i]), 0);
function pointAt(p: Path, t: number, out: Vector3) {
  let d = t * lengthOf(p);
  for (let i = 1; i < p.length; i++) {
    const seg = p[i].distanceTo(p[i - 1]);
    if (d <= seg) return out.copy(p[i - 1]).lerp(p[i], seg ? d / seg : 0);
    d -= seg;
  }
  return out.copy(p[p.length - 1]);
}

function Traces({ paths }: { paths: Path[] }) {
  const segs = useMemo(() => paths.flatMap((p) => p.slice(1).map((v, i) => [p[i], v] as const)), [paths]);
  const pads = useMemo(() => paths.filter((p) => p.length > 2).map((p) => p[p.length - 1]), [paths]);
  const traceRef = useRef<InstancedMesh>(null);
  const padRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D(), dir = new Vector3(), up = new Vector3(1, 0, 0);
    segs.forEach(([a, b], i) => {
      dir.subVectors(b, a);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.copy(new Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
      o.scale.set(dir.length() + 0.028, 1, 1);
      o.updateMatrix();
      traceRef.current!.setMatrixAt(i, o.matrix);
    });
    traceRef.current!.instanceMatrix.needsUpdate = true;
    pads.forEach((p, i) => { o.position.copy(p); o.quaternion.identity(); o.scale.set(1, 1, 1); o.updateMatrix(); padRef.current!.setMatrixAt(i, o.matrix); });
    padRef.current!.instanceMatrix.needsUpdate = true;
  }, [segs, pads]);
  return (
    <>
      <instancedMesh ref={traceRef} args={[undefined, undefined, segs.length]}>
        <boxGeometry args={[1, 0.008, 0.028]} />
        <meshStandardMaterial color="#b9844f" metalness={0.85} roughness={0.32} />
      </instancedMesh>
      <instancedMesh ref={padRef} args={[undefined, undefined, pads.length]}>
        <cylinderGeometry args={[0.055, 0.055, 0.014, 20]} />
        <meshStandardMaterial color="#d3a06b" metalness={0.9} roughness={0.25} />
      </instancedMesh>
    </>
  );
}

function Pulses({ paths }: { paths: Path[] }) {
  const ref = useRef<InstancedMesh>(null);
  const pulses = useMemo(() => {
    const r = rng(42);
    return Array.from({ length: 22 }, (_, i) => ({ path: Math.floor(r() * paths.length), t: r(), speed: 0.12 + r() * 0.22, dir: i % 3 === 0 ? -1 : 1 }));
  }, [paths]);
  const o = useMemo(() => new Object3D(), []);
  const v = useMemo(() => new Vector3(), []);
  useLayoutEffect(() => {
    const c = new Color();
    pulses.forEach((_, i) => ref.current!.setColorAt(i, c.set(i % 4 === 0 ? "#c4a6dd" : "#ffb27a")));
    ref.current!.instanceColor!.needsUpdate = true;
  }, [pulses]);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    pulses.forEach((p, i) => {
      const path = paths[p.path];
      p.t = (p.t + (step * p.speed * p.dir * 2.2) / Math.max(0.5, lengthOf(path)) + 1) % 1;
      pointAt(path, p.t, v);
      const fade = Math.sin(Math.PI * p.t); // grow in from the pin, fade out at the pad
      o.position.copy(v).setY(0.085);
      o.scale.setScalar(0.35 + fade * 0.65);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pulses.length]}>
      <sphereGeometry args={[0.026, 12, 12]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Board({ progress }: { progress: React.RefObject<number> }) {
  const group = useRef<Group>(null);
  const paths = useMemo(route, []);
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const p = progress.current ?? 0;
    const k = 1 - Math.pow(0.001, dt); // frame-rate independent easing
    const rx = 0.92 - p * 0.35 + -state.pointer.y * 0.08;
    const ry = -0.42 + state.pointer.x * 0.22 + p * 0.5;
    g.rotation.x += (rx - g.rotation.x) * k;
    g.rotation.y += (ry - g.rotation.y) * k;
    g.position.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.05 - p * 0.6;
  });
  return (
    <group ref={group} rotation={[0.92, -0.42, 0]} scale={0.98}>
      {/* FR-4 board in deep aubergine with a soldermask sheen */}
      <RoundedBox args={[5.2, 0.12, 3.4]} radius={0.06} smoothness={4}>
        <meshPhysicalMaterial color="#1f1426" roughness={0.42} metalness={0.15} clearcoat={0.6} clearcoatRoughness={0.35} />
      </RoundedBox>
      {/* Mounting holes */}
      {[[-2.35, -1.45], [2.35, -1.45], [-2.35, 1.45], [2.35, 1.45]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x * 0.99, 0.062, z * 0.97]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.06, 0.1, 24]} />
          <meshStandardMaterial color="#d3a06b" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      <Traces paths={paths} />
      <Pulses paths={paths} />
      {/* Processor: liquid-glass package over a violet die */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.92, 0.05, 0.92]} />
        <meshStandardMaterial color="#3a1450" emissive="#5b1d86" emissiveIntensity={0.55} roughness={0.4} />
      </mesh>
      <RoundedBox args={[1.22, 0.2, 1.22]} radius={0.06} smoothness={4} position={[0, 0.17, 0]}>
        {/* Glass without transmission (which costs a second full render pass): translucent clearcoat + environment reflections. */}
        <meshPhysicalMaterial color="#d9c6f0" transparent opacity={0.38} roughness={0.05} metalness={0.1} clearcoat={1} clearcoatRoughness={0.04} envMapIntensity={2.2} depthWrite={false} />
      </RoundedBox>
      {/* Supporting components */}
      {[[-1.55, 0.75, 0.62, 0.36], [1.6, -0.7, 0.5, 0.5], [1.55, 0.78, 0.36, 0.22], [-1.6, -0.78, 0.44, 0.28]].map(([x, z, w, d]) => (
        <RoundedBox key={`${x}${z}`} args={[w, 0.09, d]} radius={0.02} position={[x, 0.11, z]}>
          <meshStandardMaterial color="#120d16" roughness={0.5} metalness={0.2} />
        </RoundedBox>
      ))}
      {[[-0.95, 1.0], [-0.8, 1.0], [0.85, -1.0], [1.0, -1.0], [1.05, 0.25]].map(([x, z]) => (
        <mesh key={`c${x}${z}`} position={[x, 0.16, z]}>
          <cylinderGeometry args={[0.07, 0.07, 0.2, 20]} />
          <meshStandardMaterial color="#cfc5b8" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** Fast first-impression check: if the first two seconds run below ~15 fps, hand over to the static hero. */
function StartupProbe({ onSlow }: { onSlow?: () => void }) {
  const state = useRef({ start: 0, frames: 0, done: false });
  useFrame(({ clock }) => {
    const s = state.current;
    if (s.done) return;
    if (!s.start) s.start = clock.elapsedTime;
    s.frames++;
    const t = clock.elapsedTime - s.start;
    if (t >= 2) { s.done = true; if (s.frames / t < 15) onSlow?.(); }
  });
  return null;
}

export default function CircuitBoard({ progress, onUnsupported }: { progress: React.RefObject<number>; onUnsupported?: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [dpr, setDpr] = useState(1.5);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className="absolute inset-0" aria-hidden>
      <Canvas eventSource={typeof document !== "undefined" ? document.body : undefined} eventPrefix="client" frameloop={visible ? "always" : "never"}
        dpr={dpr} camera={{ position: [0, 0.3, 7.8], fov: 36 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}>
        {/* Adaptive quality: drop resolution on sustained low frame rates; give up on WebGL if that is not enough. */}
        <StartupProbe onSlow={onUnsupported} />
        <PerformanceMonitor bounds={() => [40, 58]} flipflops={2} onDecline={() => setDpr(1)} onFallback={() => onUnsupported?.()} />
        <ambientLight intensity={0.25} />
        <directionalLight position={[3, 5, 4]} intensity={1.6} color="#fff4ea" />
        <pointLight position={[-3, 1.5, 2]} intensity={6} color="#8b4bc0" distance={9} />
        <Board progress={progress} />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.4} color="#6b2e93" position={[-5, 2, -3]} scale={[8, 5, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#f1b487" position={[5, -1, -3]} scale={[6, 4, 1]} />
          <Lightformer form="rect" intensity={3.5} color="#ffffff" position={[1, 5, 3]} rotation-x={-Math.PI / 3} scale={[6, 2, 1]} />
          <Lightformer form="circle" intensity={2} color="#ffffff" position={[-2, 3, 5]} scale={1.5} />
        </Environment>
      </Canvas>
    </div>
  );
}
