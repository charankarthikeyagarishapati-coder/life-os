import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export type CoreOrbMood = 'calm' | 'alert' | 'complete'

interface LifeCoreOrb3DProps {
  mood: CoreOrbMood
  subtle?: boolean
}

const MOOD_COLORS: Record<
  CoreOrbMood,
  { core: string; rim: string; ring: string; speed: number }
> = {
  calm: { core: '#4F46E5', rim: '#22D3EE', ring: '#818CF8', speed: 0.7 },
  alert: { core: '#F59E0B', rim: '#FB7185', ring: '#FBBF24', speed: 1.4 },
  complete: { core: '#10B981', rim: '#22D3EE', ring: '#34D399', speed: 1.0 },
}

function BreathingCore({ mood, subtle }: LifeCoreOrb3DProps) {
  const groupRef = useRef<THREE.Group>(null)
  const orbRef = useRef<THREE.Mesh>(null)
  const ring1Ref = useRef<THREE.Mesh>(null)
  const ring2Ref = useRef<THREE.Mesh>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const hovered = useRef(false)
  const tRef = useRef(0)

  const targetCore = useRef(new THREE.Color(MOOD_COLORS[mood].core))
  const targetRim = useRef(new THREE.Color(MOOD_COLORS[mood].rim))
  const matRef = useRef<THREE.MeshPhysicalMaterial>(null)
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null)

  const basePositionsRef = useRef<Float32Array | null>(null)

  useEffect(() => {
    targetCore.current.set(MOOD_COLORS[mood].core)
    targetRim.current.set(MOOD_COLORS[mood].rim)
  }, [mood])

  const pageHiddenRef = useRef(false)

  useEffect(() => {
    const onHide = () => {
      pageHiddenRef.current = true
    }
    const onShow = () => {
      pageHiddenRef.current = document.hidden
    }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onShow)
    }
  }, [])

  useFrame((_, delta) => {
    if (document.hidden || pageHiddenRef.current) return
    const dt = Math.min(delta, 0.05)
    const spec = MOOD_COLORS[mood]
    tRef.current += dt * spec.speed * (subtle ? 0.55 : 1)
    const t = tRef.current

    // Gentle organic vertex displacement (breathing iridescent core)
    if (orbRef.current) {
      const geo = orbRef.current.geometry
      const posAttr = geo.attributes.position as THREE.BufferAttribute
      const arr = posAttr.array as Float32Array
      if (!basePositionsRef.current || basePositionsRef.current.length !== arr.length) {
        basePositionsRef.current = Float32Array.from(arr)
      }
      const base = basePositionsRef.current
      const amp = subtle ? 0.045 : hovered.current ? 0.11 : 0.075
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i]
        const by = base[i + 1]
        const bz = base[i + 2]
        const wave =
          Math.sin(bx * 2.5 + t * 1.4) *
          Math.cos(by * 2.4 - t * 1.1) *
          Math.sin(bz * 2.6 + t * 0.9)
        const scale = 1 + wave * amp
        arr[i] = bx * scale
        arr[i + 1] = by * scale
        arr[i + 2] = bz * scale
      }
      posAttr.needsUpdate = true
      geo.computeVertexNormals()
      orbRef.current.rotation.y += dt * 0.28
      orbRef.current.rotation.x = Math.sin(t * 0.4) * 0.18
    }

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        pointer.current.x * 0.55,
        Math.min(1, dt * 4),
      )
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        -pointer.current.y * 0.4,
        Math.min(1, dt * 4),
      )
    }

    if (ring1Ref.current) ring1Ref.current.rotation.z += dt * 0.35
    if (ring2Ref.current) ring2Ref.current.rotation.z -= dt * 0.22

    if (matRef.current) {
      matRef.current.color.lerp(targetCore.current, Math.min(1, dt * 3))
      matRef.current.emissive.lerp(targetRim.current, Math.min(1, dt * 3))
    }
    if (ringMatRef.current) {
      ringMatRef.current.color.lerp(targetRim.current, Math.min(1, dt * 3))
    }
  })

  return (
    <group
      ref={groupRef}
      onPointerOver={() => {
        hovered.current = true
      }}
      onPointerOut={() => {
        hovered.current = false
        pointer.current = { x: 0, y: 0 }
      }}
      onPointerMove={(e) => {
        pointer.current = { x: e.pointer.x, y: e.pointer.y }
      }}
    >
      <mesh ref={orbRef}>
        <icosahedronGeometry args={[0.95, 5]} />
        <meshPhysicalMaterial
          ref={matRef}
          color={MOOD_COLORS[mood].core}
          emissive={MOOD_COLORS[mood].rim}
          emissiveIntensity={0.34}
          roughness={0.14}
          metalness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.08}
          transparent
          opacity={0.92}
        />
      </mesh>

      <mesh ref={ring1Ref} rotation={[Math.PI / 2.35, 0.35, 0]}>
        <torusGeometry args={[1.42, 0.018, 12, 72]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color={MOOD_COLORS[mood].rim}
          transparent
          opacity={0.62}
        />
      </mesh>

      <mesh ref={ring2Ref} rotation={[Math.PI / 1.85, -0.55, 0.4]}>
        <torusGeometry args={[1.64, 0.012, 12, 72]} />
        <meshBasicMaterial color={MOOD_COLORS[mood].ring} transparent opacity={0.35} />
      </mesh>
    </group>
  )
}

export default function LifeCoreOrb3D({ mood, subtle = false }: LifeCoreOrb3DProps) {
  const [lost, setLost] = useState(false)
  const [maxDpr] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 1.25 : 1.75,
  )

  if (lost) {
    return (
      <div
        aria-hidden="true"
        className="h-full w-full rounded-full"
        style={{
          background:
            mood === 'alert'
              ? 'radial-gradient(circle at 35% 30%, #FDE68A, #F59E0B 50%, #FB7185 100%)'
              : mood === 'complete'
                ? 'radial-gradient(circle at 35% 30%, #6EE7B7, #10B981 52%, #22D3EE 100%)'
                : 'radial-gradient(circle at 35% 30%, #A5B4FC, #4F46E5 52%, #22D3EE 100%)',
        }}
      />
    )
  }

  return (
    <Canvas
      dpr={[1, maxDpr]}
      camera={{ position: [0, 0, 4.1], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          setLost(true)
        })
      }}
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 5, 6]} intensity={1.5} color="#FFFFFF" />
      <directionalLight position={[-4, -2, 3]} intensity={0.85} color="#22D3EE" />
      <pointLight position={[0, 2, -2]} intensity={0.7} color="#818CF8" />
      <BreathingCore mood={mood} subtle={subtle} />
    </Canvas>
  )
}
