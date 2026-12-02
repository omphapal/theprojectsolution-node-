"use client";
import { Suspense, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Bounds, Center, ContactShadows, Environment, Html, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { RotateCcw } from "lucide-react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return (
    <Bounds fit clip observe margin={1.3}>
      <Center>
        <primitive object={scene} />
      </Center>
    </Bounds>
  );
}

/**
 * Interactive GLB/GLTF viewer: rotate, zoom, reset. Only mounted when a real model URL exists.
 * Supports Draco/Meshopt-compressed files via drei's loader defaults.
 */
export default function ModelViewer({ url, label }: { url: string; label: string }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="rounded-xl border hairline p-6 text-sm text-slate-soft">The 3D model could not be loaded.</p>;
  return (
    <div className="relative h-[420px] overflow-hidden rounded-2xl bg-navy md:h-[520px]" role="group" aria-label={`Interactive 3D model: ${label}`}>
      <Canvas dpr={[1, 1.75]} camera={{ position: [3, 2, 4], fov: 38 }} onError={() => setFailed(true)}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 6, 3]} intensity={2} />
        <Environment resolution={128}>
          <Lightformer form="rect" intensity={3} position={[0, 5, -4]} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={1.5} position={[-5, 1, 2]} scale={[3, 5, 1]} />
        </Environment>
        <Suspense fallback={<Html center className="text-sm text-white/70">Loading model…</Html>}>
          <Model url={url} />
        </Suspense>
        <ContactShadows position={[0, -1, 0]} opacity={0.5} scale={10} blur={2.4} />
        <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={1.5} maxDistance={12} />
      </Canvas>
      <button type="button" onClick={() => controls.current?.reset()} className="absolute right-3 top-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-sm text-white backdrop-blur hover:bg-white/20">
        <RotateCcw size={15} aria-hidden /> Reset view
      </button>
      <p className="pointer-events-none absolute bottom-3 left-4 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-white/60">Drag to rotate · scroll to zoom</p>
    </div>
  );
}
