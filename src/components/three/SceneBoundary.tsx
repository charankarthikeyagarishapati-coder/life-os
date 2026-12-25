import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'

interface SceneBoundaryProps {
  children: ReactNode
  fallback: ReactNode
  loadingFallback?: ReactNode
}

interface SceneBoundaryState {
  hasError: boolean
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  SceneBoundaryState
> {
  state: SceneBoundaryState = { hasError: false }

  static getDerivedStateFromError(): SceneBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[LifeOS 3D] Falling back to 2D view:', error.message, info)
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback
    }
    return this.props.children
  }
}

export function SceneBoundary({
  children,
  fallback,
  loadingFallback,
}: SceneBoundaryProps) {
  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Suspense fallback={loadingFallback ?? fallback}>{children}</Suspense>
    </WebGLErrorBoundary>
  )
}
