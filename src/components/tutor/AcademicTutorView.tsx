import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react'
import { getTodayISO } from '../../data/moneyConstants'
import {
  generateCourseRoadmap,
  generateFollowUpReply,
  generateRevisionSummary,
  getGeminiModelName,
  isGeminiConfigured,
} from '../../services/tutorService'
import { tutorStorage } from '../../services/tutorStorage'
import { workspaceMetaStorage } from '../../services/workspaceMetaStorage'
import type {
  Course,
  RevisionCard,
  SubjectTag,
  TutorStep,
} from '../../types/tutor'
import { WorkspacePageHeader } from '../ui/WorkspacePageHeader'
import { PrerequisiteRoadmap } from './PrerequisiteRoadmap'
import { RevisionVault } from './RevisionVault'
import { SocraticChatPanel } from './SocraticChatPanel'
import { TopicLauncher } from './TopicLauncher'

type TutorTab = 'study' | 'vault'

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function AcademicTutorView() {
  const [courses, setCourses] = useState<Course[]>(() =>
    tutorStorage.loadCourses(),
  )
  const [revisionCards, setRevisionCards] = useState<RevisionCard[]>(() =>
    tutorStorage.loadRevisionCards(),
  )
  const [activeCourseId, setActiveCourseId] = useState<string>(() =>
    tutorStorage.loadActiveCourseId(courses),
  )
  const [activeTab, setActiveTab] = useState<TutorTab>('study')
  const [showNewTopicModal, setShowNewTopicModal] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [isReplying, setIsReplying] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [demoBadgeDismissed, setDemoBadgeDismissed] = useState(false)
  const liveGeminiEnabled = isGeminiConfigured()

  const activeCourse =
    courses.find((c) => c.id === activeCourseId) ?? courses[0]

  const [selectedStepId, setSelectedStepId] = useState<string>(
    () => activeCourse?.activeStepId ?? activeCourse?.steps[0]?.id ?? '',
  )

  const activeStep =
    activeCourse?.steps.find(
      (s) => s.id === selectedStepId && s.status !== 'locked',
    ) ??
    activeCourse?.steps.find((s) => s.id === activeCourse.activeStepId) ??
    activeCourse?.steps[0]

  useEffect(() => {
    tutorStorage.saveCourses(courses)
  }, [courses])

  useEffect(() => {
    tutorStorage.saveRevisionCards(revisionCards)
  }, [revisionCards])

  useEffect(() => {
    if (activeCourseId) tutorStorage.saveActiveCourseId(activeCourseId)
  }, [activeCourseId])

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur))
    }, 3200)
  }

  const handleSelectCourse = (courseId: string) => {
    setActiveCourseId(courseId)
    const found = courses.find((c) => c.id === courseId)
    if (found) {
      setSelectedStepId(found.activeStepId || found.steps[0]?.id || '')
    }
    setActiveTab('study')
    setShowNewTopicModal(false)
  }

  const handleCreateCourse = async (topic: string, subject: SubjectTag) => {
    setIsCreating(true)
    try {
      const created = await generateCourseRoadmap(topic, subject)
      setCourses((prev) => [created, ...prev])
      setActiveCourseId(created.id)
      setSelectedStepId(created.steps[0].id)
      setActiveTab('study')
      setShowNewTopicModal(false)
      showToast(`Created roadmap for "${created.topic}".`)
    } finally {
      setIsCreating(false)
    }
  }

  const handleDeleteCourse = (courseId: string) => {
    setCourses((prev) => {
      const remaining = prev.filter((c) => c.id !== courseId)
      if (remaining.length > 0 && activeCourseId === courseId) {
        setActiveCourseId(remaining[0].id)
        setSelectedStepId(
          remaining[0].activeStepId || remaining[0].steps[0]?.id || '',
        )
      }
      return remaining
    })
  }

  const handleSendMessage = async (stepId: string, text: string) => {
    if (!activeCourse || !activeStep) return
    const userMsg = {
      id: makeId('msg'),
      role: 'user' as const,
      kind: 'qa' as const,
      content: text,
      timestamp: new Date().toISOString(),
    }

    setCourses((prev) =>
      prev.map((course) => {
        if (course.id !== activeCourse.id) return course
        return {
          ...course,
          updatedAt: new Date().toISOString(),
          steps: course.steps.map((s) =>
            s.id === stepId ? { ...s, messages: [...s.messages, userMsg] } : s,
          ),
        }
      }),
    )

    setIsReplying(true)
    try {
      const reply = await generateFollowUpReply(activeCourse, activeStep, text)
      const tutorMsg = {
        id: makeId('msg'),
        role: 'tutor' as const,
        kind: 'qa' as const,
        content: reply,
        timestamp: new Date().toISOString(),
      }
      setCourses((prev) =>
        prev.map((course) => {
          if (course.id !== activeCourse.id) return course
          return {
            ...course,
            updatedAt: new Date().toISOString(),
            steps: course.steps.map((s) =>
              s.id === stepId
                ? { ...s, messages: [...s.messages, tutorMsg] }
                : s,
            ),
          }
        }),
      )
    } finally {
      setIsReplying(false)
    }
  }

  const handleQuizPassed = (stepId: string) => {
    if (!activeCourse) return
    setCourses((prev) =>
      prev.map((course) => {
        if (course.id !== activeCourse.id) return course
        return {
          ...course,
          steps: course.steps.map((s) =>
            s.id === stepId ? { ...s, quizPassed: true } : s,
          ),
        }
      }),
    )
  }

  const advanceAndUpdateStep = (
    stepId: string,
    mode: 'mastered' | 'skipped',
  ) => {
    if (!activeCourse) return
    const stepIndex = activeCourse.steps.findIndex((s) => s.id === stepId)
    if (stepIndex < 0) return

    const targetStep = activeCourse.steps[stepIndex]
    const nextStep = activeCourse.steps[stepIndex + 1]
    const now = new Date().toISOString()

    setCourses((prev) =>
      prev.map((course) => {
        if (course.id !== activeCourse.id) return course
        const updatedSteps: TutorStep[] = course.steps.map((s, idx) => {
          if (idx === stepIndex) {
            return {
              ...s,
              status: mode,
              quizPassed: mode === 'mastered' ? true : s.quizPassed,
              masteredAt: mode === 'mastered' ? now : s.masteredAt,
            }
          }
          if (idx === stepIndex + 1 && s.status === 'locked') {
            return { ...s, status: 'active' }
          }
          return s
        })
        const newActiveId =
          nextStep && nextStep.status === 'locked'
            ? nextStep.id
            : course.activeStepId
        return {
          ...course,
          updatedAt: now,
          activeStepId: newActiveId,
          steps: updatedSteps,
        }
      }),
    )

    if (mode === 'mastered') {
      // Cross-module sync: auto-check "Academic Tutor Step" habit in Productivity!
      workspaceMetaStorage.markTutorStepCompleted(getTodayISO())

      void generateRevisionSummary(activeCourse, targetStep).then((summary) => {
        setRevisionCards((prev) => {
          const exists = prev.some(
            (card) =>
              card.courseId === activeCourse.id &&
              card.stepId === targetStep.id,
          )
          if (exists) return prev
          const newCard: RevisionCard = {
            id: makeId('rev'),
            courseId: activeCourse.id,
            stepId: targetStep.id,
            topic: activeCourse.topic,
            stepTitle: targetStep.title,
            subject: activeCourse.subject,
            takeaways: summary.takeaways,
            formulas: summary.formulas,
            personalNote: '',
            savedAt: now,
            source: 'mastered',
          }
          return [newCard, ...prev]
        })
      })

      showToast(
        nextStep
          ? `"${targetStep.title}" mastered, saved to Revision Vault, & synced to Productivity!`
          : `Course complete! "${targetStep.title}" saved to Revision Vault.`,
      )
    } else {
      showToast(
        nextStep
          ? `Skipped "${targetStep.title}". Step ${nextStep.order} unlocked.`
          : `Skipped "${targetStep.title}".`,
      )
    }

    if (nextStep) setSelectedStepId(nextStep.id)
  }

  const handleAddQuickVaultNote = (entry: {
    subject: SubjectTag
    topic: string
    stepTitle: string
    personalNote: string
    formula?: string
  }) => {
    setRevisionCards((prev) => [
      {
        id: makeId('rev'),
        topic: entry.topic,
        stepTitle: entry.stepTitle,
        subject: entry.subject,
        takeaways: [],
        formulas: entry.formula ? [entry.formula] : [],
        personalNote: entry.personalNote,
        savedAt: new Date().toISOString(),
        source: 'manual',
      },
      ...prev,
    ])
    showToast(`Saved quick note under ${entry.subject}.`)
  }

  const handleResetSampleCourses = () => {
    const seed = tutorStorage.resetToSeed()
    setCourses(seed.courses)
    setRevisionCards(seed.revisionCards)
    setActiveCourseId(seed.activeCourseId)
    setSelectedStepId(seed.courses[0]?.steps[0]?.id ?? '')
    setActiveTab('study')
    showToast('Sample courses restored.')
  }

  const currentStepIdx =
    activeCourse?.steps.findIndex((s) => s.id === activeStep?.id) ?? -1
  const hasNextStep =
    activeCourse != null &&
    currentStepIdx >= 0 &&
    currentStepIdx < activeCourse.steps.length - 1

  return (
    <div className="space-y-6">
      <WorkspacePageHeader<TutorTab>
        pageName="Academic Tutor"
        title="Academic Tutor"
        subtitle={
          liveGeminiEnabled
            ? `Zero-to-pro Socratic study room · ${getGeminiModelName()}`
            : 'Zero-to-pro Socratic study room · Demo Mode'
        }
        tabs={[
          { id: 'study', label: 'Study Room' },
          { id: 'vault', label: 'Revision Vault', badge: revisionCards.length },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowNewTopicModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              New Topic
            </button>
            <button
              type="button"
              onClick={handleResetSampleCourses}
              title="Reset sample courses"
              className="inline-flex items-center rounded-lg border border-[#263042] bg-[#11161f] p-2 text-slate-400 hover:text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {!liveGeminiEnabled && !demoBadgeDismissed && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-amber-300" />
            Demo Mode — add <code className="font-mono">VITE_GEMINI_API_KEY</code> in{' '}
            <code className="font-mono">.env</code> for live AI.
          </span>
          <button
            type="button"
            onClick={() => setDemoBadgeDismissed(true)}
            aria-label="Dismiss demo notice"
            className="rounded p-1 hover:bg-amber-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Sub-Tab 1: 2-Pane Study Room */}
      {activeTab === 'study' ? (
        <div className="space-y-4">
          {/* Minimal Inline Course Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {courses.map((course) => {
              const isSelected = course.id === activeCourse?.id
              const done = course.steps.filter(
                (s) => s.status === 'mastered' || s.status === 'skipped',
              ).length
              const pct =
                course.steps.length > 0
                  ? Math.round((done / course.steps.length) * 100)
                  : 0
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => handleSelectCourse(course.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-[#1e2634] bg-[#11161f] text-slate-300 hover:border-[#2c384b]'
                  }`}
                >
                  <span>{course.topic}</span>
                  <span className="tabular-nums text-slate-400">{pct}%</span>
                </button>
              )
            })}
          </div>

          {activeCourse && activeStep && (
            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
              {/* Narrow Left Column: Prerequisite Roadmap */}
              <div className="lg:col-span-4">
                <PrerequisiteRoadmap
                  course={activeCourse}
                  selectedStepId={activeStep.id}
                  onSelectStep={(step) => setSelectedStepId(step.id)}
                  onSkipActiveStep={(stepId) =>
                    advanceAndUpdateStep(stepId, 'skipped')
                  }
                />
              </div>

              {/* Spacious Right Column: Built-in AI Tutor Workspace */}
              <div className="lg:col-span-8">
                <SocraticChatPanel
                  key={activeStep.id}
                  course={activeCourse}
                  step={activeStep}
                  isReplying={isReplying}
                  hasNextStep={hasNextStep}
                  onSendMessage={handleSendMessage}
                  onQuizPassed={handleQuizPassed}
                  onMarkMastered={(stepId) =>
                    advanceAndUpdateStep(stepId, 'mastered')
                  }
                  onSkipStep={(stepId) =>
                    advanceAndUpdateStep(stepId, 'skipped')
                  }
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sub-Tab 2: Revision Vault */
        <RevisionVault
          cards={revisionCards}
          onAddNote={handleAddQuickVaultNote}
          onUpdatePersonalNote={(id, personalNote) =>
            setRevisionCards((prev) =>
              prev.map((c) => (c.id === id ? { ...c, personalNote } : c)),
            )
          }
          onDeleteCard={(id) =>
            setRevisionCards((prev) => prev.filter((c) => c.id !== id))
          }
        />
      )}

      {/* + New Topic Modal */}
      {showNewTopicModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start new course"
          onClick={() => setShowNewTopicModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-100">
                Start a New Topic
              </h2>
              <button
                type="button"
                onClick={() => setShowNewTopicModal(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <TopicLauncher
                courses={courses}
                activeCourseId={activeCourse?.id ?? ''}
                isCreating={isCreating}
                onSelectCourse={handleSelectCourse}
                onCreateCourse={handleCreateCourse}
                onDeleteCourse={handleDeleteCourse}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
