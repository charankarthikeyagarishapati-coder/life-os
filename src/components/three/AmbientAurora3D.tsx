import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ViewId } from '../../types/navigation'

interface AmbientAurora3DProps {
  activeView: ViewId
  theme: 'dark' | 'light'
  subtle?: boolean
}

const VIEW_PALETTES: Record<ViewId, { c1: string; c2: string; c3: string }> = {
  overview: { c1: '#4F46E5', c2: '#22D3EE', c3: '#818CF8' },
  'money-manager': { c1: '#10B981', c2: '#14B8A6', c3: '#0EA5E9' },
  'academic-tutor': { c1: '#8B5CF6', c2: '#4F46E5', c3: '#22D3EE' },
  'day-planner': { c1: '#F59E0B', c2: '#FB7185', c3: '#6366F1' },
  'self-productivity': { c1: '#06B6D4', c2: '#4F46E5', c3: '#34D399' },
  studio: { c1: '#8B5CF6', c2: '#22D3EE', c3: '#4F46E5' },
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform float uOpacity;
  uniform float uIsLight;

  // Compact 2D value-noise flow (fast on mobile GPUs)
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(0.17, 0.31);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 parallax = (uPointer - 0.5) * 0.14;
    vec2 p = (uv + parallax) * vec2(2.4, 1.8);

    float t = uTime * 0.16;
    float n1 = fbm(p + vec2(t, -t * 0.45));
    float n2 = fbm(p * 1.25 - vec2(t * 0.6, t * 0.35) + n1 * 0.7);

    float ribbon1 = smoothstep(0.28, 0.85, sin((uv.x * 3.1 + n1 * 2.2 + t * 0.9)) * 0.5 + 0.5)
                    * smoothstep(1.0, 0.05, abs(uv.y - 0.78 + n2 * 0.25));
    float ribbon2 = smoothstep(0.32, 0.88, cos((uv.x * 2.4 - n2 * 2.0 - t * 0.7)) * 0.5 + 0.5)
                    * smoothstep(0.95, 0.12, abs(uv.y - 0.24 - n1 * 0.22));
    float glow = fbm(p * 0.9 + vec2(-t * 0.25, t * 0.2)) * smoothstep(1.0, 0.0, length(uv - vec2(0.22 + parallax.x, 0.85)));

    vec3 col = uColor1 * ribbon1 * 0.75 + uColor2 * ribbon2 * 0.65 + uColor3 * glow * 0.48;
    float alpha = clamp((ribbon1 * 0.55 + ribbon2 * 0.45 + glow * 0.35) * uOpacity, 0.0, mix(0.34, 0.18, uIsLight));
    gl_FragColor = vec4(col, alpha);
  }
`

function AuroraPlane({
  activeView,
  theme,
  subtle,
}: AmbientAurora3DProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const pointerRef = useRef(new THREE.Vector2(0.5, 0.5))
  const targetC1 = useRef(new THREE.Color(VIEW_PALETTES[activeView].c1))
  const targetC2 = useRef(new THREE.Color(VIEW_PALETTES[activeView].c2))
  const targetC3 = useRef(new THREE.Color(VIEW_PALETTES[activeView].c3))

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uColor1: { value: new THREE.Color(VIEW_PALETTES.overview.c1) },
      uColor2: { value: new THREE.Color(VIEW_PALETTES.overview.c2) },
      uColor3: { value: new THREE.Color(VIEW_PALETTES.overview.c3) },
      uOpacity: { value: subtle ? 0.32 : 0.62 },
      uIsLight: { value: theme === 'light' ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    const pal = VIEW_PALETTES[activeView]
    targetC1.current.set(pal.c1)
    targetC2.current.set(pal.c2)
    targetC3.current.set(pal.c3)
  }, [activeView])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointerRef.current.set(
        e.clientX / Math.max(1, window.innerWidth),
        1 - e.clientY / Math.max(1, window.innerHeight),
      )
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  const pageHiddenRef = useRef(false)

  useEffect(() => {
    const onVis = () => {
      pageHiddenRef.current = document.hidden
    }
    const onHide = () => {
      pageHiddenRef.current = true
    }
    const onShow = () => {
      pageHiddenRef.current = document.hidden
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onHide)
    window.addEventListener('pageshow', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onHide)
      window.removeEventListener('pageshow', onShow)
    }
  }, [])

  useFrame((_, delta) => {
    if (!matRef.current) return
    if (document.hidden || pageHiddenRef.current) return
    const speed = subtle ? 0.45 : 1.0
    const u = matRef.current.uniforms
    u.uTime.value += Math.min(delta, 0.05) * speed
    u.uPointer.value.lerp(pointerRef.current, Math.min(1, delta * 2.5))
    u.uColor1.value.lerp(targetC1.current, Math.min(1, delta * 1.8))
    u.uColor2.value.lerp(targetC2.current, Math.min(1, delta * 1.8))
    u.uColor3.value.lerp(targetC3.current, Math.min(1, delta * 1.8))
    u.uOpacity.value = THREE.MathUtils.lerp(
      u.uOpacity.value,
      subtle ? 0.28 : theme === 'light' ? 0.32 : 0.58,
      Math.min(1, delta * 3),
    )
    u.uIsLight.value = THREE.MathUtils.lerp(
      u.uIsLight.value,
      theme === 'light' ? 1.0 : 0.0,
      Math.min(1, delta * 3),
    )
  })

  return (
    <mesh>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  )
}

export default function AmbientAurora3D({
  activeView,
  theme,
  subtle = false,
}: AmbientAurora3DProps) {
  const [contextLost, setContextLost] = useState(false)
  const [maxDpr] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 1.25 : 1.5,
  )

  if (contextLost) {
    return (
      <div
        aria-hidden="true"
        className="aurora-css-fallback pointer-events-none fixed inset-0 z-0"
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <Canvas
        dpr={[1, maxDpr]}
        orthographic
        camera={{ zoom: 1, position: [0, 0, 1] }}
        gl={{
          antialias: false,
          alpha: true,
          powerPreference: 'low-power',
          preserveDrawingBuffer: false,
        }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            setContextLost(true)
          })
        }}
      >
        <AuroraPlane activeView={activeView} theme={theme} subtle={subtle} />
      </Canvas>
    </div>
  )
}
