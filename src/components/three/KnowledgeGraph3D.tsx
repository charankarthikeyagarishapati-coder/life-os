import { useMemo, useRef, useState } from 'react'
import { Html, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TutorStep } from '../../types/tutor'

interface KnowledgeGraph3DProps {
  steps: TutorStep[]
  selectedStepId: string
  onSelectStep: (step: TutorStep) => void
}

interface NodeMeshProps {
  step: TutorStep
  position: [number, number, number]
  isSelected: boolean
  isHovered: boolean
  onHover: (id: string | null) => void
  onSelect: (step: TutorStep) => void
}

function StepNodeMesh({
  step,
  position,
  isSelected,
  isHovered,
  onHover,
  onSelect,
}: NodeMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  const isMastered = step.status === 'mastered'
  const isSkipped = step.status === 'skipped'
  const isActive = step.status === 'active'
  const isLocked = step.status === 'locked'

  const radius = isActive ? 0.44 : isMastered || isSkipped ? 0.34 : 0.28
  const color = isMastered
    ? '#10b981'
    : isActive
      ? '#34d399'
      : isSkipped
        ? '#64748b'
        : '#334155'

  useFrame((state, delta) => {
    if (meshRef.current) {
      const bob =
        Math.sin(state.clock.elapsedTime * 1.4 + step.order * 1.2) *
        (isActive ? 0.08 : 0.03)
      meshRef.current.position.y = position[1] + bob
      const targetScale = isHovered && !isLocked ? 1.15 : isSelected ? 1.08 : 1
      meshRef.current.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        1 - Math.exp(-delta * 10),
      )
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.9
      ringRef.current.rotation.x = Math.PI / 2.6
      ringRef.current.position.y =
        position[1] + Math.sin(state.clock.elapsedTime * 1.4 + step.order * 1.2) * 0.08
    }
  })

  return (
    <group>
      <mesh
        ref={meshRef}
        position={position}
        onPointerOver={(e) => {
          e.stopPropagation()
          if (!isLocked) document.body.style.cursor = 'pointer'
          onHover(step.id)
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
          onHover(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          if (!isLocked) onSelect(step)
        }}
      >
        <icosahedronGeometry args={[radius, 3]} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={isLocked ? 0.42 : 0.9}
          roughness={isLocked ? 0.65 : 0.16}
          metalness={0.12}
          clearcoat={isLocked ? 0.1 : 0.9}
          emissive={color}
          emissiveIntensity={
            isMastered ? 0.35 : isActive ? 0.42 : isHovered && !isLocked ? 0.2 : 0.03
          }
        />
      </mesh>

      {/* Rotating orbital ring for active step */}
      {isActive && (
        <mesh ref={ringRef} position={position}>
          <torusGeometry args={[0.64, 0.025, 16, 48]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={0.65}
            transparent
            opacity={0.85}
          />
        </mesh>
      )}

      {/* Lightweight HTML label anchored below node */}
      <Html
        position={[position[0], position[1] - (isActive ? 0.8 : 0.62), position[2]]}
        center
        distanceFactor={8}
        style={{ pointerEvents: 'none' }}
      >
        <div
          className={`whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-medium ${
            isMastered
              ? 'border-emerald-500/40 bg-[#0d1118]/90 text-emerald-300'
              : isActive
                ? 'border-emerald-400/60 bg-[#0d1118]/95 text-slate-50'
                : isLocked
                  ? 'border-[#1e2634] bg-[#0d1118]/75 text-slate-500'
                  : 'border-[#263042] bg-[#0d1118]/90 text-slate-300'
          }`}
        >
          {isMastered ? '✓ ' : ''}
          S{step.order}: {step.title.length > 18 ? `${step.title.slice(0, 17)}…` : step.title}
        </div>
      </Html>
    </group>
  )
}

export default function KnowledgeGraph3D({
  steps,
  selectedStepId,
  onSelectStep,
}: KnowledgeGraph3DProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const positions = useMemo<Array<[number, number, number]>>(() => {
    const count = steps.length
    return steps.map((step, i) => {
      const progress = count > 1 ? i / (count - 1) - 0.5 : 0
      const x = (i % 2 === 0 ? -0.55 : 0.55) * (count > 2 ? 1 : 0.4)
      const y = -progress * 3.1
      const z = step.status === 'locked' ? -0.55 : step.status === 'active' ? 0.35 : 0
      return [x, y, z]
    })
  }, [steps])

  const hoveredStep = hoveredId
    ? steps.find((s) => s.id === hoveredId) ?? null
    : null

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-lg border border-[#1e2634] bg-[#0d1118]">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 5.2], fov: 44 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[4, 5, 6]} intensity={1.3} color="#f8fafc" />
        <directionalLight position={[-3, -2, 3]} intensity={0.5} color="#34d399" />

        {/* Connection lines between sequential steps */}
        {positions.slice(0, -1).map((pos, idx) => {
          const next = positions[idx + 1]
          const unlocked =
            steps[idx].status === 'mastered' || steps[idx].status === 'skipped'
          return (
            <Line
              key={`edge-${steps[idx].id}`}
              points={[pos, next]}
              color={unlocked ? '#10b981' : '#334155'}
              lineWidth={unlocked ? 2 : 1.2}
              transparent
              opacity={unlocked ? 0.8 : 0.45}
            />
          )
        })}

        {steps.map((step, idx) => (
          <StepNodeMesh
            key={step.id}
            step={step}
            position={positions[idx]}
            isSelected={step.id === selectedStepId}
            isHovered={step.id === hoveredId}
            onHover={setHoveredId}
            onSelect={onSelectStep}
          />
        ))}

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          maxPolarAngle={Math.PI / 1.6}
          minPolarAngle={Math.PI / 3}
        />
      </Canvas>

      {/* Compact Hover Readout */}
      {hoveredStep && (
        <div className="pointer-events-none absolute left-3 top-3 max-w-[230px] rounded-lg border border-[#263042] bg-[#11161f]/95 px-3 py-2 text-[11px]">
          <p className="font-semibold text-slate-100">
            Step {hoveredStep.order}: {hoveredStep.title}
          </p>
          <p className="mt-0.5 text-slate-400">
            {hoveredStep.status === 'locked'
              ? 'Locked — master or skip previous step first.'
              : hoveredStep.status === 'mastered'
                ? 'Mastered — click to review'
                : 'Active — click to study'}
          </p>
        </div>
      )}

      <span className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-slate-500">
        Drag to orbit · Click node to open
      </span>
    </div>
  )
}
