"use client";
import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, Lightformer } from "@react-three/drei";
import type { Group, Mesh } from "three";

/**
 * Liquid-glass objects for the hero. Physically based transmissive material with
 * iridescence, lit by coloured Lightformers rendered into a local environment map
 * (no HDR download). Rendering pauses whenever the canvas is offscreen.
 */
function GlassShape({ kind, color, ...props }: { kind: "knot" | "ico" | "capsule" | "torus"; color: string; position: [number, number, number]; scale: number; speed: number }) {
  const ref = useRef<Mesh>(null);
  useFrame((_, dt) => { if (ref.current) { ref.current.rotation.x += dt * 0.12 * props.speed; ref.current.rotation.y += dt * 0.18 * props.speed; } });
  return (
    <Float speed={props.speed} rotationIntensity={0.6} floatIntensity={1.4}>
      <mesh ref={ref} position={props.position} scale={props.scale}>
        {kind === "knot" && <torusKnotGeometry args={[0.7, 0.26, 180, 32]} />}
        {kind === "ico" && <icosahedronGeometry args={[0.9, 1]} />}
        {kind === "capsule" && <capsuleGeometry args={[0.38, 0.9, 12, 32]} />}
        {kind === "torus" && <torusGeometry args={[0.75, 0.24, 48, 96]} />}
        <meshPhysicalMaterial color={color} transmission={1} thickness={1.4} roughness={0.08} ior={1.45}
          iridescence={1} iridescenceIOR={1.3} iridescenceThicknessMinimum={120} iridescenceThicknessMaximum={680} clearcoat={1} clearcoatRoughness={0.1}
          attenuationColor={color} attenuationDistance={2.2} envMapIntensity={1.6} />
      </mesh>
    </Float>
  );
}

function Rig() {
  const group = useRef<Group>(null);
  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y += (state.pointer.x * 0.35 - group.current.rotation.y) * 0.04;
    group.current.rotation.x += (-state.pointer.y * 0.2 - group.current.rotation.x) * 0.04;
  });
  return (
    <group ref={group}>
      <GlassShape kind="knot" color="#b48cff" position={[2.2, 1.5, -0.8]} scale={0.78} speed={1.2} />
      <GlassShape kind="ico" color="#7fd8ff" position={[-2.3, -1.7, -1.4]} scale={0.5} speed={1.6} />
      <GlassShape kind="torus" color="#ff9aa8" position={[1.7, -2.1, -0.4]} scale={0.5} speed={1.4} />
      <GlassShape kind="capsule" color="#ffd68a" position={[-1.5, 2.2, -2]} scale={0.42} speed={1.8} />
    </group>
  );
}

export default function HeroOrbs() {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className="absolute inset-0" aria-hidden>
      <Canvas eventSource={typeof document !== "undefined" ? document.body : undefined} eventPrefix="client" frameloop={visible ? "always" : "never"} dpr={[1, 1.5]} camera={{ position: [0, 0, 7], fov: 42 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}>
        <ambientLight intensity={0.4} />
        <directionalLight position={[3, 4, 5]} intensity={1.2} />
        <Rig />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={3} color="#7b3fe4" position={[-5, 2, -4]} scale={[8, 5, 1]} />
          <Lightformer form="rect" intensity={3} color="#3b6cff" position={[5, -2, -4]} scale={[8, 5, 1]} />
          <Lightformer form="ring" intensity={4} color="#f2508f" position={[0, 4, -6]} scale={4} />
          <Lightformer form="rect" intensity={2.5} color="#22c7e8" position={[0, -5, 2]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
          <Lightformer form="circle" intensity={5} color="#ffffff" position={[2, 3, 5]} scale={2} />
        </Environment>
      </Canvas>
    </div>
  );
}
