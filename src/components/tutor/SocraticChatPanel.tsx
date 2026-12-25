import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FastForward,
  Loader2,
  Send,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react'
import type { Course, TutorStep } from '../../types/tutor'
import { AiCopilotOrb } from '../three/AiCopilotOrb'

interface SocraticChatPanelProps {
  course: Course
  step: TutorStep
  isReplying: boolean
  hasNextStep: boolean
  onSendMessage: (stepId: string, text: string) => Promise<void>
  onQuizPassed: (stepId: string) => void
  onMarkMastered: (stepId: string) => void
  onSkipStep: (stepId: string) => void
}

const QUICK_PROMPTS = [
  'Give another example',
  'Explain simpler',
  'Show formal rule',
  'Common mistakes',
]

function renderFormattedText(content: string) {
  const lines = content.split('\n')
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1" />
        }
        if (trimmed.startsWith('•') || trimmed.startsWith('- ')) {
          const text = trimmed.replace(/^[•-]\s*/, '')
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
              <p className="text-sm leading-relaxed text-slate-100">{text}</p>
            </div>
          )
        }
        return (
          <p key={idx} className="text-sm leading-relaxed text-slate-100">
            {line}
          </p>
        )
      })}
    </div>
  )
}

export function SocraticChatPanel({
  course,
  step,
  isReplying,
  hasNextStep,
  onSendMessage,
  onQuizPassed,
  onMarkMastered,
  onSkipStep,
}: SocraticChatPanelProps) {
  const [input, setInput] = useState('')
  const [showQuiz, setShowQuiz] = useState(true)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [quizSubmitted, setQuizSubmitted] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [step.messages.length, isReplying])

  const allQuestionsAnswered =
    step.quiz.length > 0 &&
    step.quiz.every((q) => typeof answers[q.id] === 'number')

  const correctCount = step.quiz.filter(
    (q) => answers[q.id] === q.correctIndex,
  ).length

  const quizScorePerfect =
    step.quiz.length > 0 && correctCount === step.quiz.length

  const handleSubmitChat = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = input.trim()
    if (!clean || isReplying) return
    setInput('')
    await onSendMessage(step.id, clean)
  }

  const handleCheckQuiz = () => {
    if (!allQuestionsAnswered) return
    setQuizSubmitted(true)
    if (quizScorePerfect && !step.quizPassed) {
      onQuizPassed(step.id)
    }
  }

  const handleRetryQuiz = () => {
    setAnswers({})
    setQuizSubmitted(false)
  }

  const isMastered = step.status === 'mastered'
  const isSkipped = step.status === 'skipped'

  return (
    <section
      aria-label={`Interactive Socratic tutor for ${step.title}`}
      className="flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-xl shadow-black/30"
    >
      {/* Active Step Header */}
      <div className="flex flex-col gap-3 border-b border-slate-700/80 bg-slate-950/70 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <AiCopilotOrb state={isReplying ? 'loading' : 'idle'} size={36} />
          <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-200 ring-1 ring-inset ring-cyan-400/40">
              Step {step.order} of {course.steps.length}
            </span>
            <span className="text-xs font-medium text-slate-300">
              {course.topic}
            </span>
            {isMastered && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mastered
              </span>
            )}
            {isSkipped && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-500 bg-slate-700/70 px-2.5 py-0.5 text-xs font-semibold text-slate-100">
                <FastForward className="h-3.5 w-3.5" />
                Skipped
              </span>
            )}
          </div>
          <h3 className="text-xl font-bold text-white">{step.title}</h3>
          <p className="text-sm text-slate-300">
            <span className="font-semibold text-slate-100">Goal:</span>{' '}
            {step.objective}
          </p>
          </div>
        </div>

        {/* Step Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isMastered && (
            <button
              type="button"
              onClick={() => onMarkMastered(step.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                step.quizPassed
                  ? 'bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-300'
                  : 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {hasNextStep ? 'Mark Mastered & Unlock Next' : 'Mark Mastered'}
            </button>
          )}
          {step.status === 'active' && (
            <button
              type="button"
              onClick={() => onSkipStep(step.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-700"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip
            </button>
          )}
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="max-h-[420px] min-h-[260px] space-y-4 overflow-y-auto bg-slate-950/40 p-5">
        {step.messages.map((msg) => {
          const isTutor = msg.role === 'tutor'
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                isTutor ? 'justify-start' : 'justify-end'
              }`}
            >
              {isTutor && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/20 text-cyan-200">
                  <Bot className="h-4 w-4" />
                </span>
              )}

              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 shadow-md ${
                  isTutor
                    ? 'border border-slate-700 bg-slate-900 text-slate-100'
                    : 'border border-cyan-400/50 bg-cyan-500/20 text-white'
                }`}
              >
                <p
                  className={`mb-1 text-[11px] font-bold uppercase tracking-wider ${
                    isTutor ? 'text-cyan-300' : 'text-cyan-100'
                  }`}
                >
                  {isTutor ? 'Socratic Tutor' : 'You'}
                </p>
                {renderFormattedText(msg.content)}
              </div>

              {!isTutor && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-600 bg-slate-800 text-slate-100">
                  <User className="h-4 w-4" />
                </span>
              )}
            </div>
          )
        })}

        {isReplying && (
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/20 text-cyan-200">
              <Bot className="h-4 w-4" />
            </span>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
              Thinking through an explanation...
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Follow-up Q&A Input */}
      <div className="space-y-3 border-t border-slate-700/80 bg-slate-900 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isReplying}
              onClick={() => onSendMessage(step.id, prompt)}
              className="rounded-full border border-slate-600 bg-slate-950 px-3 py-1 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/60 hover:bg-slate-800 hover:text-cyan-200 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmitChat} className="flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask a follow-up about "${step.title}"...`}
            aria-label="Ask the Socratic tutor a follow-up question"
            className="flex-1 rounded-xl border border-slate-600 bg-slate-950 px-4 py-2.5 text-sm font-medium text-slate-50 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
          />
          <button
            type="submit"
            disabled={!input.trim() || isReplying}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>

      {/* Interactive "Check My Understanding" Mini-Quiz */}
      <div className="border-t border-slate-700/80 bg-slate-950/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <div>
              <h4 className="text-sm font-bold text-white">
                Check My Understanding ({step.quiz.length} quick{' '}
                {step.quiz.length === 1 ? 'question' : 'questions'})
              </h4>
              <p className="text-xs text-slate-300">
                {step.quizPassed
                  ? 'Quiz passed! You are ready to mark this step Mastered and unlock the next one.'
                  : 'Answer correctly to build confidence before unlocking the next step.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowQuiz((prev) => !prev)}
            className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-slate-400"
          >
            {showQuiz ? 'Hide Quiz' : 'Show Quiz'}
          </button>
        </div>

        {showQuiz && (
          <div className="mt-4 space-y-4">
            {step.quiz.map((q, qIndex) => {
              const chosen = answers[q.id]
              const isCorrect = chosen === q.correctIndex

              return (
                <div
                  key={q.id}
                  className="space-y-2.5 rounded-xl border border-slate-700 bg-slate-900 p-4"
                >
                  <p className="text-sm font-semibold text-slate-50">
                    Q{qIndex + 1}. {q.question}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const isPicked = chosen === optIdx
                      const isAnswer = optIdx === q.correctIndex

                      let btnStyle =
                        'border-slate-700 bg-slate-950 text-slate-100 hover:border-cyan-400/70 hover:bg-slate-800'
                      if (quizSubmitted) {
                        if (isAnswer) {
                          btnStyle =
                            'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                        } else if (isPicked && !isAnswer) {
                          btnStyle =
                            'border-red-400 bg-red-500/20 text-red-100 font-semibold'
                        } else {
                          btnStyle =
                            'border-slate-800 bg-slate-950/60 text-slate-300'
                        }
                      } else if (isPicked) {
                        btnStyle =
                          'border-cyan-400 bg-cyan-500/20 text-white ring-1 ring-inset ring-cyan-400/40 font-semibold'
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs leading-snug transition-all sm:text-sm ${btnStyle}`}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      )
                    })}
                  </div>

                  {quizSubmitted && (
                    <div
                      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium leading-relaxed ${
                        isCorrect
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                          : 'border-red-400/40 bg-red-500/15 text-red-100'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                      )}
                      <span>{q.explanation}</span>
                    </div>
                  )}
                </div>
              )
            })}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {quizSubmitted ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p
                    className={`text-sm font-bold ${
                      quizScorePerfect ? 'text-emerald-300' : 'text-amber-200'
                    }`}
                  >
                    Score: {correctCount}/{step.quiz.length}
                    {quizScorePerfect
                      ? ' — Excellent! Ready to master this step.'
                      : ' — Review the explanations and try again!'}
                  </p>
                  {!quizScorePerfect && (
                    <button
                      type="button"
                      onClick={handleRetryQuiz}
                      className="rounded-lg border border-slate-500 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                    >
                      Retry Quiz
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-xs text-slate-300">
                  Select an option for each question to check your understanding.
                </span>
              )}

              {!quizSubmitted && (
                <button
                  type="button"
                  disabled={!allQuestionsAnswered}
                  onClick={handleCheckQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Check Answers
                </button>
              )}

              {quizSubmitted && quizScorePerfect && !isMastered && (
                <button
                  type="button"
                  onClick={() => onMarkMastered(step.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {hasNextStep
                    ? 'Mark Mastered & Save to Vault'
                    : 'Finish Course & Save to Vault'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
