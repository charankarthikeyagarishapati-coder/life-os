import { lazy, useState } from 'react'
import { Box, CheckCircle2, FastForward, List, Lock, PlayCircle } from 'lucide-react'
import { useVisuals } from '../../context/useVisuals'
import { SUBJECT_BADGE_CLASSES } from '../../data/tutorConstants'
import type { Course, TutorStep } from '../../types/tutor'
import { SceneBoundary } from '../three/SceneBoundary'

const LazyKnowledgeGraph3D = lazy(() => import('../three/KnowledgeGraph3D'))

interface PrerequisiteRoadmapProps {
  course: Course
  selectedStepId: string
  onSelectStep: (step: TutorStep) => void
  onSkipActiveStep: (stepId: string) => void
}

export function PrerequisiteRoadmap({
  course,
  selectedStepId,
  onSelectStep,
  onSkipActiveStep,
}: PrerequisiteRoadmapProps) {
  const { use3D } = useVisuals()
  const [prefer3D, setPrefer3D] = useState(true)
  const show3DGraph = use3D && prefer3D

  const totalSteps = course.steps.length
  const completedSteps = course.steps.filter(
    (s) => s.status === 'mastered' || s.status === 'skipped',
  ).length
  const masteredOnly = course.steps.filter((s) => s.status === 'mastered').length
  const masteryPercent =
    totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0

  return (
    <aside
      aria-label="Prerequisite learning roadmap"
      className="space-y-5 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      {/* Course Header & Progress */}
      <div className="space-y-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${SUBJECT_BADGE_CLASSES[course.subject]}`}
          >
            {course.subject}
          </span>
          <div className="flex items-center gap-1.5">
            {use3D && (
              <div className="inline-flex rounded-md border border-[#263042] bg-[#0d1118] p-0.5">
                <button
                  type="button"
                  onClick={() => setPrefer3D(false)}
                  aria-label="2D list view"
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    !prefer3D
                      ? 'bg-[#1a2230] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <List className="h-3 w-3" />
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setPrefer3D(true)}
                  aria-label="3D knowledge graph view"
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    prefer3D
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Box className="h-3 w-3" />
                  3D
                </button>
              </div>
            )}
            <span className="text-xs font-semibold text-slate-300">
              Zero → Pro
            </span>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-50">{course.topic}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {course.description}
          </p>
        </div>

        {/* Mastery Progress Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">
              Topic Mastery Progress
            </span>
            <span className="font-bold tabular-nums text-emerald-300">
              {masteryPercent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-inset ring-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
              style={{ width: `${masteryPercent}%` }}
            />
          </div>
          <p className="text-[11px] font-medium text-slate-400">
            {masteredOnly} mastered · {completedSteps}/{totalSteps} steps unlocked
          </p>
        </div>
      </div>

      {/* 3D Interactive Knowledge Graph OR 2D Sequential List */}
      {(() => {
        const list2D = (
          <ol className="space-y-2.5">
            {course.steps.map((step, index) => {
              const isSelected = step.id === selectedStepId
              const isLocked = step.status === 'locked'
              const isMastered = step.status === 'mastered'
              const isSkipped = step.status === 'skipped'
              const isActive = step.status === 'active'

              const containerStyle = isLocked
                ? 'border-slate-800 bg-slate-950/60 opacity-75 cursor-not-allowed'
                : isSelected
                  ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-inset ring-cyan-400/40'
                  : isMastered
                    ? 'border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-400/70'
                    : isSkipped
                      ? 'border-slate-600 bg-slate-950/80 hover:border-slate-500'
                      : 'border-slate-700 bg-slate-950/80 hover:border-cyan-400/60'

              return (
                <li key={step.id} className="relative">
                  {index < course.steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[22px] top-12 h-4 w-0.5 ${
                        isMastered || isSkipped
                          ? 'bg-emerald-500/50'
                          : 'bg-slate-700'
                      }`}
                    />
                  )}

                  <div className={`rounded-xl border p-3 transition-all ${containerStyle}`}>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => onSelectStep(step)}
                      title={
                        isLocked
                          ? 'Master or skip the current active step to unlock'
                          : `Open Step ${step.order}: ${step.title}`
                      }
                      className={`flex w-full items-start gap-3 text-left focus:outline-none ${
                        isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                          isMastered
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                            : isSkipped
                              ? 'border-slate-500 bg-slate-800 text-slate-200'
                              : isActive
                                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {isMastered ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : isSkipped ? (
                          <FastForward className="h-3.5 w-3.5" />
                        ) : isLocked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <PlayCircle className="h-4 w-4" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-wide ${
                              isMastered
                                ? 'text-emerald-300'
                                : isActive
                                  ? 'text-cyan-300'
                                  : isSkipped
                                    ? 'text-slate-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            Step {step.order}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              isMastered
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : isSkipped
                                  ? 'bg-slate-700 text-slate-200'
                                  : isActive
                                    ? 'bg-cyan-500/20 text-cyan-200'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {step.status}
                          </span>
                        </div>
                        <p
                          className={`mt-0.5 text-sm font-semibold ${
                            isLocked ? 'text-slate-300' : 'text-slate-50'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="mt-1 text-xs leading-snug text-slate-300">
                          {step.summary}
                        </p>
                      </div>
                    </button>

                    {isActive && (
                      <div className="mt-2.5 border-t border-slate-700/70 pt-2">
                        <button
                          type="button"
                          onClick={() => onSkipActiveStep(step.id)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-400/60 hover:bg-slate-800 hover:text-cyan-200"
                        >
                          <FastForward className="h-3.5 w-3.5" />
                          I already know this — Skip
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )

        if (!show3DGraph) return list2D

        const activeStep = course.steps.find((s) => s.status === 'active')
        return (
          <div className="space-y-3">
            <SceneBoundary fallback={list2D}>
              <LazyKnowledgeGraph3D
                steps={course.steps}
                selectedStepId={selectedStepId}
                onSelectStep={onSelectStep}
              />
            </SceneBoundary>
            {activeStep && (
              <button
                type="button"
                onClick={() => onSkipActiveStep(activeStep.id)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <FastForward className="h-3.5 w-3.5" />
                Skip Step {activeStep.order}: {activeStep.title}
              </button>
            )}
          </div>
        )
      })()}
    </aside>
  )
}
