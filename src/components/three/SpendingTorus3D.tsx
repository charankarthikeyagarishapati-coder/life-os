import { useEffect, useMemo, useRef, useState } from 'react'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { formatINR } from '../../data/moneyConstants'
import type { CategoryFilter } from '../../types/money'

export interface TorusSegmentDatum {
  name: string
  value: number
  percent: number
  color: string
  count: number
}

interface SpendingTorus3DProps {
  data: TorusSegmentDatum[]
  totalSpending: number
  activeCategoryFilter: CategoryFilter
  onSelectCategory: (category: string) => void
}

interface SegmentMeshProps {
  segment: TorusSegmentDatum
  startAngle: number
  arcAngle: number
  isHovered: boolean
  isSelected: boolean
  isDimmed: boolean
  onHover: (name: string | null) => void
  onClick: (name: string) => void
}

function TorusSegmentMesh({
  segment,
  startAngle,
  arcAngle,
  isHovered,
  isSelected,
  isDimmed,
  onHover,
  onClick,
}: SegmentMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const midAngle = startAngle + arcAngle / 2

  const geometry = useMemo(() => {
    const gap = Math.min(0.045, arcAngle * 0.12)
    const effectiveArc = Math.max(0.08, arcAngle - gap)
    const geo = new THREE.TorusGeometry(
      1.35,
      0.38,
      28,
      Math.max(12, Math.round(effectiveArc * 28)),
      effectiveArc,
    )
    return geo
  }, [arcAngle])

  useEffect(() => {
    return () => {
      geometry.dispose()
    }
  }, [geometry])

  useFrame((_, delta) => {
    if (!meshRef.current) return
    const targetOffset = isSelected ? 0.22 : isHovered ? 0.16 : 0
    const tx = Math.cos(midAngle) * targetOffset
    const ty = Math.sin(midAngle) * targetOffset
    const tz = isSelected ? 0.12 : isHovered ? 0.08 : 0
    const factor = 1 - Math.exp(-delta * 10)
    meshRef.current.position.x = THREE.MathUtils.lerp(
      meshRef.current.position.x,
      tx,
      factor,
    )
    meshRef.current.position.y = THREE.MathUtils.lerp(
      meshRef.current.position.y,
      ty,
      factor,
    )
    meshRef.current.position.z = THREE.MathUtils.lerp(
      meshRef.current.position.z,
      tz,
      factor,
    )
  })

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      rotation={[0, 0, startAngle + Math.min(0.045, arcAngle * 0.12) / 2]}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
        onHover(segment.name)
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
        onHover(null)
      }}
      onClick={(e) => {
        e.stopPropagation()
        onClick(segment.name)
      }}
    >
      <meshPhysicalMaterial
        color={segment.color}
        transparent
        opacity={isDimmed ? 0.3 : 0.88}
        roughness={0.18}
        metalness={0.08}
        clearcoat={0.9}
        clearcoatRoughness={0.12}
        emissive={segment.color}
        emissiveIntensity={isSelected ? 0.38 : isHovered ? 0.25 : 0.06}
      />
    </mesh>
  )
}

function TorusScene({
  data,
  activeCategoryFilter,
  hovered,
  setHovered,
  onSelectCategory,
}: {
  data: TorusSegmentDatum[]
  activeCategoryFilter: CategoryFilter
  hovered: string | null
  setHovered: (name: string | null) => void
  onSelectCategory: (category: string) => void
}) {
  const groupRef = useRef<THREE.Group>(null)

  const layout = useMemo(() => {
    const total = data.reduce((s, d) => s + d.value, 0) || 1
    let cursor = Math.PI / 2
    return data.map((seg) => {
      const arcAngle = (seg.value / total) * Math.PI * 2
      const startAngle = cursor
      cursor += arcAngle
      return { segment: seg, startAngle, arcAngle }
    })
  }, [data])

  useFrame((_, delta) => {
    if (!groupRef.current || hovered) return
    groupRef.current.rotation.z += delta * 0.05
  })

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 5, 6]} intensity={1.35} color="#f8fafc" />
      <directionalLight position={[-4, -3, 3]} intensity={0.55} color="#6ee7b7" />
      <pointLight position={[0, 0, 3]} intensity={0.45} color="#22d3ee" />

      <group ref={groupRef} rotation={[-0.52, 0.22, 0]}>
        {layout.map(({ segment, startAngle, arcAngle }) => {
          const isSelected = activeCategoryFilter === segment.name
          const isHovered = hovered === segment.name
          const isDimmed =
            (activeCategoryFilter !== 'All' && !isSelected && !isHovered) ||
            (hovered !== null && !isHovered && !isSelected)
          return (
            <TorusSegmentMesh
              key={segment.name}
              segment={segment}
              startAngle={startAngle}
              arcAngle={arcAngle}
              isHovered={isHovered}
              isSelected={isSelected}
              isDimmed={isDimmed}
              onHover={setHovered}
              onClick={onSelectCategory}
            />
          )
        })}
      </group>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        maxPolarAngle={Math.PI / 1.4}
        minPolarAngle={Math.PI / 4}
      />
    </>
  )
}

export default function SpendingTorus3D({
  data,
  totalSpending,
  activeCategoryFilter,
  onSelectCategory,
}: SpendingTorus3DProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [maxDpr] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 1.25 : 1.75,
  )

  const focusName = hovered ?? (activeCategoryFilter !== 'All' ? activeCategoryFilter : null)
  const focusSlice = focusName
    ? data.find((d) => d.name === focusName) ?? null
    : null

  return (
    <div
      className="relative h-64 w-full overflow-hidden rounded-xl border"
      style={{
        background: 'var(--card-muted)',
        borderColor: 'var(--border)',
      }}
    >
      <Canvas
        dpr={[1, maxDpr]}
        camera={{ position: [0, 0, 4.7], fov: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      >
        <TorusScene
          data={data}
          activeCategoryFilter={activeCategoryFilter}
          hovered={hovered}
          setHovered={setHovered}
          onSelectCategory={onSelectCategory}
        />
      </Canvas>

      {/* Center Readout Overlay */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className="max-w-[130px] truncate text-[11px] font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          {focusSlice ? focusSlice.name : 'Total Spending'}
        </span>
        <span
          className="mt-0.5 text-lg font-semibold tabular-nums"
          style={{ color: 'var(--text-primary)' }}
        >
          {formatINR(focusSlice ? focusSlice.value : totalSpending)}
        </span>
        <span
          className="text-[11px] font-medium tabular-nums"
          style={{ color: 'var(--accent-from)' }}
        >
          {focusSlice ? `${focusSlice.percent.toFixed(1)}%` : `${data.length} categories`}
        </span>
      </div>

      <span
        className="pointer-events-none absolute bottom-2 right-3 text-[10px]"
        style={{ color: 'var(--text-muted)' }}
      >
        Drag to tilt · Click slice to filter
      </span>
    </div>
  )
}
