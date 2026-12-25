export type SubjectTag =
  | 'Math'
  | 'DSA'
  | 'Backend Dev'
  | 'Probability & Stats'
  | 'General'

export type StepStatus = 'locked' | 'active' | 'mastered' | 'skipped'

export interface QuizQuestion {
  id: string
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface ChatMessage {
  id: string
  role: 'tutor' | 'user'
  content: string
  timestamp: string
  kind?: 'lesson' | 'quiz-feedback' | 'qa'
}

export interface TutorStep {
  id: string
  order: number
  title: string
  summary: string
  objective: string
  keyTakeaways: string[]
  formulas: string[]
  quiz: QuizQuestion[]
  messages: ChatMessage[]
  status: StepStatus
  quizPassed: boolean
  masteredAt?: string
}

export interface Course {
  id: string
  topic: string
  subject: SubjectTag
  description: string
  createdAt: string
  updatedAt: string
  activeStepId: string
  steps: TutorStep[]
}

export interface RevisionCard {
  id: string
  courseId?: string
  stepId?: string
  topic: string
  stepTitle: string
  subject: SubjectTag
  takeaways: string[]
  formulas: string[]
  personalNote: string
  savedAt: string
  source: 'mastered' | 'manual'
}
