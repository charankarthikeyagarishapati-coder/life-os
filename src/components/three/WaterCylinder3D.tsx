import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface WaterCylinder3DProps {
  /** Current intake in milliliters */
  waterMl: number
  /** Daily goal in milliliters (e.g. 3000) */
  goalMl: number
}

function LiquidCylinderScene({ ratio }: { ratio: number }) {
  const liquidRef = useRef<THREE.Mesh>(null)
  const capRef = useRef<THREE.Mesh>(null)

  const maxHeight = 2.0
  const baseBottom = -maxHeight / 2

  useFrame((state, delta) => {
    const targetH = Math.max(0.06, Math.min(1, ratio) * maxHeight)
    const factor = 1 - Math.exp(-delta * 6.5)

    if (liquidRef.current) {
      liquidRef.current.scale.y = THREE.MathUtils.lerp(
        liquidRef.current.scale.y,
        targetH,
        factor,
      )
      liquidRef.current.position.y = baseBottom + liquidRef.current.scale.y / 2
    }

    if (capRef.current && liquidRef.current) {
      const ripple = Math.sin(state.clock.elapsedTime * 2.4) * 0.015
      capRef.current.position.y = baseBottom + liquidRef.current.scale.y + ripple
    }
  })

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 4, 5]} intensity={1.3} color="#f8fafc" />
      <directionalLight position={[-3, 1, 2]} intensity={0.6} color="#22d3ee" />

      <group rotation={[0.18, 0.35, 0]}>
        {/* Outer translucent glass cylinder */}
        <mesh>
          <cylinderGeometry args={[0.72, 0.72, maxHeight + 0.14, 36, 1, true]} />
          <meshPhysicalMaterial
            color="#94a3b8"
            transparent
            opacity={0.18}
            roughness={0.08}
            metalness={0.05}
            clearcoat={1}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Glass base disc */}
        <mesh position={[0, baseBottom - 0.04, 0]}>
          <cylinderGeometry args={[0.74, 0.74, 0.08, 36]} />
          <meshPhysicalMaterial
            color="#334155"
            transparent
            opacity={0.65}
            roughness={0.25}
          />
        </mesh>

        {/* Top rim ring */}
        <mesh position={[0, maxHeight / 2 + 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.72, 0.024, 16, 48]} />
          <meshStandardMaterial color="#64748b" roughness={0.3} metalness={0.4} />
        </mesh>

        {/* Animated cyan liquid body */}
        <mesh ref={liquidRef} position={[0, baseBottom + 0.25, 0]} scale={[1, 0.5, 1]}>
          <cylinderGeometry args={[0.66, 0.66, 1, 36]} />
          <meshPhysicalMaterial
            color="#06b6d4"
            transparent
            opacity={0.78}
            roughness={0.12}
            clearcoat={0.9}
            emissive="#0891b2"
            emissiveIntensity={0.25}
          />
        </mesh>

        {/* Liquid surface meniscus */}
        <mesh ref={capRef} position={[0, 0, 0]}>
          <cylinderGeometry args={[0.66, 0.66, 0.025, 36]} />
          <meshStandardMaterial
            color="#67e8f9"
            emissive="#22d3ee"
            emissiveIntensity={0.3}
            transparent
            opacity={0.85}
          />
        </mesh>
      </group>
    </>
  )
}

export default function WaterCylinder3D({
  waterMl,
  goalMl,
}: WaterCylinder3DProps) {
  const ratio = goalMl > 0 ? Math.min(1, waterMl / goalMl) : 0

  return (
    <div className="h-28 w-24 shrink-0 overflow-hidden rounded-lg border border-[#1e2634] bg-[#0b0e14]">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.25, 3.65], fov: 38 }}
        gl={{ antialias: true, alpha: true }}
      >
        <LiquidCylinderScene ratio={ratio} />
      </Canvas>
    </div>
  )
}
