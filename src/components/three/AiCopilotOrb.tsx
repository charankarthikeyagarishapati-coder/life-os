export type AiOrbState = 'idle' | 'loading' | 'alert'

interface AiCopilotOrbProps {
  state: AiOrbState
  size?: number
}

/**
 * Lightweight holographic liquid ring orb (zero extra WebGL context overhead).
 * Swirls faster while waiting on Gemini and rests calmly in Indigo->Cyan when idle.
 */
export function AiCopilotOrb({ state, size = 34 }: AiCopilotOrbProps) {
  const palette =
    state === 'alert'
      ? {
          core: 'radial-gradient(circle at 32% 30%, #FEF08A 0%, #F59E0B 48%, #FB7185 100%)',
          ring: 'border-amber-400/75',
          pulse: 'animate-ping',
          spinDuration: '2.4s',
          glow: '0 0 14px rgba(251, 191, 36, 0.35)',
        }
      : state === 'loading'
        ? {
            core: 'radial-gradient(circle at 32% 30%, #CFFAFE 0%, #22D3EE 46%, #4F46E5 100%)',
            ring: 'border-cyan-300/85',
            pulse: 'animate-pulse',
            spinDuration: '0.95s',
            glow: '0 0 16px rgba(34, 211, 238, 0.45)',
          }
        : {
            core: 'radial-gradient(circle at 32% 30%, #C7D2FE 0%, #4F46E5 52%, #0891B2 100%)',
            ring: 'border-indigo-400/60',
            pulse: '',
            spinDuration: '6.5s',
            glow: '0 0 12px rgba(79, 70, 229, 0.3)',
          }

  return (
    <div
      aria-label={`AI status: ${state}`}
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      {state !== 'idle' && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full border ${palette.ring} opacity-55 ${palette.pulse}`}
        />
      )}

      <span
        aria-hidden="true"
        className={`absolute inset-[1px] rounded-full border border-dashed ${palette.ring}`}
        style={{
          transform: 'rotateX(64deg) rotateZ(18deg)',
          animation: `spin ${palette.spinDuration} linear infinite`,
        }}
      />

      <span
        aria-hidden="true"
        className="relative block h-[68%] w-[68%] rounded-full"
        style={{
          background: palette.core,
          boxShadow: `inset -3px -4px 8px rgba(0,0,0,0.35), ${palette.glow}`,
        }}
      />
    </div>
  )
}
