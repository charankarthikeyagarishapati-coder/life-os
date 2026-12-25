import { useMemo, useRef, useState } from 'react'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  calculateHabitScore,
  formatShortDate,
  shiftDateISO,
} from '../../data/productivityConstants'
import type { ProductivityLogsMap } from '../../types/productivity'

interface HabitVoxelMatrix3DProps {
  logs: ProductivityLogsMap
  todayISO: string
  selectedDate: string
  onSelectDate: (date: string) => void
}

interface DayDatum {
  date: string
  score: number
  row: number
  col: number
}

const SCORE_COLORS = [
  '#1e293b', // 0
  '#064e3b', // 1
  '#047857', // 2
  '#059669', // 3
  '#10b981', // 4
  '#34d399', // 5
]

function VoxelPillar({
  day,
  isSelected,
  isHovered,
  onHover,
  onClick,
}: {
  day: DayDatum
  isSelected: boolean
  isHovered: boolean
  onHover: (day: DayDatum | null) => void
  onClick: (date: string) => void
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const targetHeight = 0.22 + day.score * 0.42
  const x = (day.col - 2.5) * 0.78
  const z = (day.row - 2) * 0.78
  const color = SCORE_COLORS[Math.min(5, Math.max(0, day.score))]

  useFrame((_, delta) => {
    if (!meshRef.current) return
    const factor = 1 - Math.exp(-delta * 8)
    const desiredScaleY = isHovered ? targetHeight * 1.12 : targetHeight
    meshRef.current.scale.y = THREE.MathUtils.lerp(
      meshRef.current.scale.y,
      desiredScaleY,
      factor,
    )
    meshRef.current.position.y = meshRef.current.scale.y / 2
  })

  return (
    <mesh
      ref={meshRef}
      position={[x, targetHeight / 2, z]}
      scale={[1, targetHeight, 1]}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
        onHover(day)
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
        onHover(null)
      }}
      onClick={(e) => {
        e.stopPropagation()
        onClick(day.date)
      }}
    >
      <boxGeometry args={[0.58, 1, 0.58]} />
      <meshPhysicalMaterial
        color={color}
        transparent
        opacity={day.score === 0 ? 0.55 : 0.88}
        roughness={0.22}
        metalness={0.08}
        clearcoat={0.75}
        emissive={isSelected ? '#34d399' : color}
        emissiveIntensity={isSelected ? 0.48 : isHovered ? 0.3 : 0.06}
      />
    </mesh>
  )
}

export default function HabitVoxelMatrix3D({
  logs,
  todayISO,
  selectedDate,
  onSelectDate,
}: HabitVoxelMatrix3DProps) {
  const [hovered, setHovered] = useState<DayDatum | null>(null)

  const days = useMemo<DayDatum[]>(() => {
    return Array.from({ length: 30 }, (_, idx) => {
      const date = shiftDateISO(todayISO, -(29 - idx))
      return {
        date,
        score: calculateHabitScore(logs[date]),
        row: Math.floor(idx / 6),
        col: idx % 6,
      }
    })
  }, [logs, todayISO])

  return (
    <div className="relative h-72 w-full overflow-hidden rounded-xl border border-[#1e2634] bg-[#0d1118]">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [4.8, 4.4, 5.2], fov: 38 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.62} />
        <directionalLight position={[5, 8, 6]} intensity={1.3} color="#f8fafc" />
        <directionalLight position={[-4, 3, -3]} intensity={0.5} color="#34d399" />

        {/* Subtle matte base grid plate */}
        <mesh position={[0, -0.05, 0]} receiveShadow>
          <boxGeometry args={[5.2, 0.08, 4.4]} />
          <meshStandardMaterial color="#11161f" roughness={0.85} />
        </mesh>

        <group>
          {days.map((day) => (
            <VoxelPillar
              key={day.date}
              day={day}
              isSelected={day.date === selectedDate}
              isHovered={hovered?.date === day.date}
              onHover={setHovered}
              onClick={onSelectDate}
            />
          ))}
        </group>

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={Math.PI / 6}
        />
      </Canvas>

      {/* Hover Tooltip Overlay */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-[#263042] bg-[#11161f]/95 px-3 py-1.5 text-xs">
        {hovered ? (
          <p className="font-medium text-slate-100">
            {formatShortDate(hovered.date)}{' '}
            <span className="ml-1.5 font-semibold text-emerald-400">
              {hovered.score}/5 habits
            </span>
          </p>
        ) : (
          <p className="text-slate-400">
            Hover a pillar for date &amp; score · Click to edit day
          </p>
        )}
      </div>

      <span className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-slate-500">
        Last 30 days · Drag to rotate
      </span>
    </div>
  )
}
