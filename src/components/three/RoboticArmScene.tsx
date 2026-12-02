"use client";
import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import type { Group } from "three";

const BODY = "#2b3038";
const JOINT = "#580070";
const ACCENT = "#f26b1d";

function Link({ length, w = 0.34 }: { length: number; w?: number }) {
  return (
    <mesh position={[0, length / 2, 0]} castShadow>
      <boxGeometry args={[w, length, w * 0.8]} />
      <meshStandardMaterial color={BODY} metalness={0.55} roughness={0.35} />
    </mesh>
  );
}
function Joint({ r = 0.26, color = JOINT }: { r?: number; color?: string }) {
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[r, r, 0.46, 40]} />
      <meshStandardMaterial color={color} metalness={0.7} roughness={0.25} />
    </mesh>
  );
}

/** Procedural industrial arm (replace with a compressed GLB via ModelViewer when you have one). */
function Arm() {
  const turret = useRef<Group>(null!);
  const shoulder = useRef<Group>(null!);
  const elbow = useRef<Group>(null!);
  const wrist = useRef<Group>(null!);
  const claw = useRef<Group>(null!);

  useFrame(({ clock, pointer }) => {
    const t = clock.elapsedTime;
    turret.current.rotation.y = -0.6 + Math.sin(t * 0.25) * 0.35 + pointer.x * 0.5;
    shoulder.current.rotation.z = -0.35 + Math.sin(t * 0.5) * 0.12 + pointer.y * 0.15;
    elbow.current.rotation.z = 1.05 + Math.sin(t * 0.7 + 1) * 0.18;
    wrist.current.rotation.z = -0.55 + Math.sin(t * 0.9) * 0.2;
    claw.current.scale.x = 0.8 + (Math.sin(t * 1.4) * 0.5 + 0.5) * 0.4;
  });

  return (
    <group position={[0, -1.35, 0]}>
      <mesh position={[0, 0.07, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[1.05, 1.2, 0.14, 64]} />
        <meshStandardMaterial color="#14161a" metalness={0.4} roughness={0.5} />
      </mesh>
      <group ref={turret}>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.55, 0.65, 0.5, 48]} />
          <meshStandardMaterial color={BODY} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.68, 0]}>
          <torusGeometry args={[0.5, 0.035, 16, 64]} />
          <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.35} />
        </mesh>
        <group ref={shoulder} position={[0, 0.85, 0]}>
          <Joint r={0.3} />
          <Link length={1.9} w={0.4} />
          <group ref={elbow} position={[0, 1.9, 0]}>
            <Joint r={0.26} color={ACCENT} />
            <Link length={1.55} w={0.32} />
            <group ref={wrist} position={[0, 1.55, 0]}>
              <Joint r={0.2} />
              <mesh position={[0, 0.3, 0]} castShadow>
                <boxGeometry args={[0.3, 0.3, 0.3]} />
                <meshStandardMaterial color={BODY} metalness={0.6} roughness={0.3} />
              </mesh>
              <group ref={claw} position={[0, 0.55, 0]}>
                {[-1, 1].map((s) => (
                  <mesh key={s} position={[s * 0.2, 0.22, 0]} castShadow>
                    <boxGeometry args={[0.08, 0.5, 0.2]} />
                    <meshStandardMaterial color="#d9d4ca" metalness={0.8} roughness={0.2} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

export default function RoboticArmScene() {
  return (
    <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ position: [4.4, 1.6, 5.4], fov: 34 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <color attach="background" args={["#211026"]} />
      <fog attach="fog" args={["#211026", 9, 18]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 7, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 5, -4]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={2} color="#6f8dff" position={[-5, 1, 2]} scale={[3, 5, 1]} />
        <Lightformer form="ring" intensity={2} color="#f26b1d" position={[4, 2, -3]} scale={2} />
      </Environment>
      <Arm />
      <ContactShadows position={[0, -1.34, 0]} opacity={0.6} scale={10} blur={2.6} far={4} />
    </Canvas>
  );
}
