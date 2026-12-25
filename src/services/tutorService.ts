import { getSupabaseAuthHeader } from '../lib/authHeaders'
import type { Course, QuizQuestion, SubjectTag, TutorStep } from '../types/tutor'

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

export function getGeminiApiKey(): string {
  // Never read client-side API key in production builds (uses /api/gemini proxy)
  if (!import.meta.env.DEV) return ''
  return String(import.meta.env.VITE_GEMINI_API_KEY ?? '').trim()
}

export function getGeminiModelName(): string {
  const configured = String(import.meta.env.VITE_GEMINI_MODEL ?? '').trim()
  return configured || DEFAULT_GEMINI_MODEL
}

export function isGeminiConfigured(): boolean {
  if (import.meta.env.PROD) return true
  const key = getGeminiApiKey()
  return Boolean(key && key !== 'your_key_here')
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
  }>
}

async function callGemini(
  prompt: string,
  options?: { json?: boolean; temperature?: number; systemInstruction?: string },
): Promise<string | null> {
  if (!isGeminiConfigured()) return null

  const model = getGeminiModelName()
  const contents = [{ role: 'user', parts: [{ text: prompt }] }]
  const generationConfig: Record<string, unknown> = {
    temperature: options?.temperature ?? 0.4,
    ...(options?.json ? { responseMimeType: 'application/json' } : {}),
  }
  const systemInstruction = options?.systemInstruction
    ? { parts: [{ text: options.systemInstruction }] }
    : undefined

  let response: Response
  if (import.meta.env.PROD) {
    const authHeaders = await getSupabaseAuthHeader()
    response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        model,
        contents,
        systemInstruction,
        generationConfig,
      }),
    })
  } else {
    const apiKey = getGeminiApiKey()
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent`
    const directBody: Record<string, unknown> = { contents, generationConfig }
    if (systemInstruction) directBody.systemInstruction = systemInstruction

    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(directBody),
    })
  }

  if (!response.ok) {
    throw new Error(`Gemini API returned HTTP ${response.status}`)
  }

  const data = (await response.json()) as GeminiResponse
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim()

  return text || null
}

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

interface StepBlueprint {
  title: string
  summary: string
  objective: string
  lesson: string
  keyTakeaways: string[]
  formulas: string[]
  quiz: Array<{
    question: string
    options: string[]
    correctIndex: number
    explanation: string
  }>
}

function isValidBlueprint(item: unknown): item is StepBlueprint {
  if (!item || typeof item !== 'object') return false
  const obj = item as Partial<StepBlueprint>
  return (
    typeof obj.title === 'string' &&
    obj.title.trim().length > 0 &&
    typeof obj.summary === 'string' &&
    typeof obj.objective === 'string' &&
    typeof obj.lesson === 'string' &&
    Array.isArray(obj.keyTakeaways) &&
    Array.isArray(obj.formulas) &&
    Array.isArray(obj.quiz) &&
    obj.quiz.length > 0 &&
    obj.quiz.every(
      (q) =>
        q &&
        typeof q.question === 'string' &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        typeof q.correctIndex === 'number' &&
        q.correctIndex >= 0 &&
        q.correctIndex < q.options.length &&
        typeof q.explanation === 'string',
    )
  )
}

function buildMockBlueprints(topic: string, subject: SubjectTag): StepBlueprint[] {
  const cleanTopic = topic.trim()
  const lower = cleanTopic.toLowerCase()

  if (lower.includes('rest') || lower.includes('api')) {
    return [
      {
        title: 'Resources, URLs & HTTP Verbs',
        summary: 'Think in nouns (resources) and standard verbs (GET, POST, PUT, DELETE).',
        objective: 'Design clean, predictable API endpoints modeled around real domain objects.',
        lesson:
          `Think of a REST API like a restaurant menu.\n• Resources are the dishes (nouns): /orders, /users/42\n• HTTP verbs are your actions: GET (view), POST (create), PATCH/PUT (update), DELETE (remove).\n\nFormal Rule:\nKeep URLs noun-based and plural (GET /tasks), never verb-based (GET /getAllTasks).`,
        keyTakeaways: [
          'Model URLs as plural nouns representing resources.',
          'Use HTTP methods (GET, POST, PATCH, DELETE) for actions.',
          'GET requests must be safe and read-only.',
        ],
        formulas: [
          'GET /resources → list',
          'POST /resources → create',
          'PATCH /resources/:id → update',
        ],
        quiz: [
          {
            question: 'Which endpoint best follows REST conventions for creating a new note?',
            options: ['GET /createNote', 'POST /notes', 'DELETE /notes/new', 'POST /getNotes'],
            correctIndex: 1,
            explanation: 'Use the plural noun /notes with POST to create a new resource.',
          },
        ],
      },
      {
        title: 'Status Codes & Error Contracts',
        summary: 'Communicate success, client mistakes, and server failures consistently.',
        objective: 'Pick accurate HTTP status codes and return structured JSON error payloads.',
        lesson:
          `Status codes are quick traffic lights for API clients:\n• 2xx = Green (200 OK, 201 Created, 204 No Content)\n• 4xx = Yellow / client fix needed (400 Bad Request, 401 Unauthorized, 404 Not Found)\n• 5xx = Red / server bug (500 Internal Server Error)\n\nAlways pair error codes with a clear JSON message so frontends know how to recover.`,
        keyTakeaways: [
          '201 Created is standard for successful POST resource creation.',
          '401 means unauthenticated; 403 means authenticated but forbidden.',
          'Consistent JSON error shapes simplify client error handling.',
        ],
        formulas: ['2xx = Success | 4xx = Client Error | 5xx = Server Error'],
        quiz: [
          {
            question: 'Which status code should a server return when a requested item ID does not exist?',
            options: ['200', '401', '404', '503'],
            correctIndex: 2,
            explanation: '404 Not Found tells the client that no resource matches that URL/ID.',
          },
        ],
      },
      {
        title: 'Pagination, Filtering & Versioning',
        summary: 'Scale list endpoints gracefully without dumping megabytes of JSON.',
        objective: 'Support query parameters for filtering, sorting, and cursor/limit pagination.',
        lesson:
          `Imagine searching an online store with 50,000 products. Returning all 50,000 at once crashes the phone!\n\nUse query params to slice data:\n• GET /products?category=shoes&limit=20&cursor=abc\n• Version breaking changes cleanly with /api/v1/...`,
        keyTakeaways: [
          'Paginate list endpoints to protect latency and memory.',
          'Filter and sort using query parameters, not separate URLs.',
          'Version public APIs before shipping breaking schema changes.',
        ],
        formulas: ['GET /items?limit=20&offset=40', 'GET /api/v1/items?sort=-createdAt'],
        quiz: [
          {
            question: 'Why should large collection endpoints always be paginated?',
            options: [
              'To hide JSON syntax',
              'To prevent oversized payloads and keep responses fast',
              'Because HTTP forbids arrays',
              'To avoid using HTTPS',
            ],
            correctIndex: 1,
            explanation: 'Pagination bounds payload size and database query work per request.',
          },
        ],
      },
      {
        title: 'Idempotency, Auth & Rate Limiting',
        summary: 'Harden APIs for real-world retries, security, and traffic spikes.',
        objective: 'Protect state-changing routes with idempotency keys, auth tokens, and quotas.',
        lesson:
          `What happens if a user double-clicks "Pay Now" on shaky Wi-Fi?\nWithout idempotency, they get charged twice!\n\nAttach an Idempotency-Key header so repeated retries safely return the original result. Pair this with JWT/session checks and rate limits (429 Too Many Requests).`,
        keyTakeaways: [
          'PUT and DELETE are naturally idempotent; POST payments need idempotency keys.',
          'Validate auth & ownership on the server for every protected resource.',
          'Return 429 Too Many Requests when clients exceed rate limits.',
        ],
        formulas: ['Idempotency: f(f(x)) = f(x)', 'Rate limit exceeded → HTTP 429'],
        quiz: [
          {
            question: 'Which HTTP status code signals that a client exceeded the API rate limit?',
            options: ['403', '409', '429', '500'],
            correctIndex: 2,
            explanation: '429 Too Many Requests specifically tells clients to back off before retrying.',
          },
        ],
      },
    ]
  }

  if (lower.includes('bayes')) {
    return [
      {
        title: 'Intuition: Updating Beliefs with Evidence',
        summary: 'Understand how prior probability shifts when new clues arrive.',
        objective: 'Frame real-world uncertainty using prior beliefs and observed evidence.',
        lesson:
          `Imagine hearing footsteps outside your door at 9 PM when your roommate always returns at 9 PM.\nYou already had a strong prior belief that it’s your roommate — the footsteps confirm it.\n\nBayes’ Theorem simply turns that common sense into exact math: start with what you believed before, weigh how well the clue fits, and update your belief.`,
        keyTakeaways: [
          'Start with the prior probability P(A) before seeing evidence.',
          'Ask how likely the evidence is assuming A is true: P(B|A).',
          'Never ignore the base rate (prior) when evaluating a test result.',
        ],
        formulas: ['Posterior ∝ Prior × Likelihood'],
        quiz: [
          {
            question: 'In Bayes’ Theorem, what is the "prior" probability?',
            options: [
              'The final updated probability after evidence',
              'Your initial probability before observing the new evidence',
              'The probability of a calculation error',
              'Always 50%',
            ],
            correctIndex: 1,
            explanation: 'The prior P(A) captures what you believed before receiving evidence B.',
          },
        ],
      },
      {
        title: 'Conditional Probability Basics',
        summary: 'Distinguish P(A|B) from P(B|A) so you never flip conditions by mistake.',
        objective: 'Read and compute conditional probabilities from sample spaces.',
        lesson:
          `Being wet given it is raining — P(Wet | Rain) — is very high!\nFlip it: raining given you are wet — P(Rain | Wet) — could be much lower (maybe you just took a shower).\n\nFormal Rule:\nP(A | B) = P(A and B) / P(B).`,
        keyTakeaways: [
          'P(A|B) means "probability of A assuming B already happened."',
          'In general, P(A|B) ≠ P(B|A).',
          'Conditioning shrinks the sample space to only outcomes where B holds.',
        ],
        formulas: ['P(A | B) = P(A ∩ B) / P(B)'],
        quiz: [
          {
            question: 'If P(A ∩ B) = 0.2 and P(B) = 0.5, what is P(A | B)?',
            options: ['0.1', '0.25', '0.4', '0.7'],
            correctIndex: 2,
            explanation: 'P(A | B) = 0.2 / 0.5 = 0.4 (40%).',
          },
        ],
      },
      {
        title: 'The Bayes Formula & Total Probability',
        summary: 'Put numerator and denominator together cleanly using concrete numbers.',
        objective: 'Compute exact posterior probabilities using the Law of Total Probability.',
        lesson:
          `Now we assemble the full formula:\nP(A | B) = [ P(B | A) × P(A) ] / P(B)\n\nWhere P(B) collects ALL ways evidence B can happen:\nP(B) = P(B|A)P(A) + P(B|¬A)P(¬A).\n\nTip: Plugging in 1,000 hypothetical people makes Bayes calculations effortless and error-free.`,
        keyTakeaways: [
          'The denominator P(B) sums true positives and false positives.',
          'Frequency trees (e.g., out of 1,000 people) prevent algebra slips.',
          'When a condition is rare, even accurate tests produce false positives.',
        ],
        formulas: [
          'P(A|B) = P(B|A)·P(A) / P(B)',
          'P(B) = P(B|A)P(A) + P(B|¬A)P(¬A)',
        ],
        quiz: [
          {
            question: 'What does the denominator P(B) represent in Bayes’ Theorem?',
            options: [
              'Only true positive cases',
              'The total probability of observing evidence B across all hypotheses',
              'The prior probability P(A)',
              '1 minus P(A)',
            ],
            correctIndex: 1,
            explanation: 'P(B) normalizes the result using every way B can occur.',
          },
        ],
      },
      {
        title: 'Real-World Applications & Base Rate Pitfalls',
        summary: 'Apply Bayes to spam filters, medical tests, and A/B experiments.',
        objective: 'Spot the base-rate fallacy and interpret sequential Bayesian updates.',
        lesson:
          `Email spam filters use Bayes every millisecond: words like "wire transfer" raise P(Spam | Word) dramatically, while trusted senders lower it.\n\nPro Insight:\nYesterday’s posterior becomes today’s prior when you collect multiple pieces of evidence sequentially!`,
        keyTakeaways: [
          'The base-rate fallacy happens when you forget how rare or common an event is.',
          'Sequential updating feeds each posterior forward as the next prior.',
          'Naive Bayes classifiers apply this cleanly across many features.',
        ],
        formulas: ['Sequential: P(A|B₁,B₂) ∝ P(B₂|A)·P(A|B₁)'],
        quiz: [
          {
            question: 'When new evidence arrives after a first Bayes update, what becomes the new prior?',
            options: ['Zero', 'The previous posterior probability', 'Always 1', 'The false positive rate'],
            correctIndex: 1,
            explanation: 'Bayesian updating chains seamlessly: the previous posterior becomes the next prior.',
          },
        ],
      },
    ]
  }

  return [
    {
      title: `${cleanTopic}: Core Intuition`,
      summary: `Start from zero — understand what ${cleanTopic} solves using an everyday analogy.`,
      objective: `Explain ${cleanTopic} in plain English without jargon or formulas.`,
      lesson:
        `Let’s build your mastery of ${cleanTopic} (${subject}) from the ground up!\n\nThink of ${cleanTopic} as a practical mental tool designed to solve a real bottleneck: organizing complexity so you can predict outcomes faster and more reliably.\n\nBefore touching formal notation, ask yourself:\n• What real problem does ${cleanTopic} solve?\n• What simple everyday system behaves just like it?\n\nAsk me anything below for a tailored analogy, or take the mini-quiz to unlock Step 2!`,
      keyTakeaways: [
        `Start every new ${subject} concept with a concrete real-world analogy before rules.`,
        `Clarify the input, transformation, and output of ${cleanTopic}.`,
        'If you can explain the idea in two simple sentences, the foundation is solid.',
      ],
      formulas: [`Mental Model: Problem → ${cleanTopic} → Outcome`],
      quiz: [
        {
          question: `What is the smartest first step when learning ${cleanTopic} from scratch?`,
          options: [
            'Memorize every formula immediately',
            'Understand the core problem and a concrete real-world analogy first',
            'Skip straight to edge cases',
            'Avoid practicing examples',
          ],
          correctIndex: 1,
          explanation:
            'Intuition anchors formulas in memory so you can derive and debug rules under exam pressure.',
        },
        {
          question: 'How can you quickly verify you actually grasp a foundational step?',
          options: [
            'Re-read the title ten times',
            'Explain the idea clearly in your own plain words with an example',
            'Copy notes verbatim',
            'Only highlight keywords',
          ],
          correctIndex: 1,
          explanation:
            'Active explanation (Feynman technique) exposes gaps immediately and locks understanding in.',
        },
      ],
    },
    {
      title: `Building Blocks of ${cleanTopic}`,
      summary: `Break ${cleanTopic} into its essential vocabulary, components, and rules.`,
      objective: `Identify each core component and how it interacts with the others.`,
      lesson:
        `Now that you have the intuition, let’s name the moving parts of ${cleanTopic}.\n\nEvery solid system has three layers:\n• Inputs & Definitions — what goes in and the exact terms we use.\n• Core Rules / Invariants — what must always stay true.\n• Smallest Worked Example — tracing one tiny case by hand.\n\nType any term or confusion below and we’ll break it down step by step!`,
      keyTakeaways: [
        `Write down the 3–5 core invariants that never break in ${cleanTopic}.`,
        'Trace the smallest possible example by hand before scaling up.',
        'Connect every formal term back to Step 1’s real-world analogy.',
      ],
      formulas: ['Invariant Check: Input matches rules → Valid state'],
      quiz: [
        {
          question: 'Why should you trace the smallest possible example by hand?',
          options: [
            'It wastes less ink',
            'It reveals how the rules behave without hiding errors in big numbers',
            'It skips definitions',
            'It replaces testing',
          ],
          correctIndex: 1,
          explanation:
            'Tiny hand-traced examples make every state transition crystal clear.',
        },
      ],
    },
    {
      title: `Guided Practice & Patterns`,
      summary: `Apply ${cleanTopic} to realistic scenarios and recognize recurring patterns.`,
      objective: `Solve standard problems independently and catch common mistakes early.`,
      lesson:
        `Knowledge sticks when you use it! For ${cleanTopic}, focus on spotting the 2–3 patterns that appear 80% of the time in exams and real projects.\n\nA reliable problem-solving loop:\n• Restate what the problem gives and asks for.\n• Pick the matching ${cleanTopic} pattern.\n• Sanity-check your final result against a quick estimate or boundary case.`,
      keyTakeaways: [
        `Most ${cleanTopic} problems reduce to a handful of repeatable patterns.`,
        'Always verify boundary cases (zero, empty, maximum, or negative inputs).',
        'Review mistakes immediately to turn weak spots into strengths.',
      ],
      formulas: ['Solve Loop: Identify → Apply Pattern → Verify Edge Case'],
      quiz: [
        {
          question: 'What habit catches the most errors after solving a problem?',
          options: [
            'Submitting immediately without checking',
            'Testing your answer against a simple estimate or boundary case',
            'Changing your answer randomly',
            'Memorizing the problem number',
          ],
          correctIndex: 1,
          explanation:
            'Quick sanity checks against edge cases or estimates immediately reveal flawed assumptions.',
        },
      ],
    },
    {
      title: `Pro Mastery & Edge Cases`,
      summary: `Explore trade-offs, performance limits, and real-world applications of ${cleanTopic}.`,
      objective: `Reason about when to use ${cleanTopic}, when NOT to, and how to optimize it.`,
      lesson:
        `Final pro milestone! Mastery means knowing not only HOW ${cleanTopic} works, but WHEN to choose it over alternatives.\n\nAsk three pro questions:\n• What are its bottlenecks or failure modes?\n• What simpler tool solves small cases faster?\n• How do professionals test or verify ${cleanTopic} in production or exams?\n\nComplete the quiz and mark Mastered to archive your Revision Vault notes!`,
      keyTakeaways: [
        `True mastery of ${cleanTopic} includes knowing its limits and trade-offs.`,
        'Compare performance and clarity against alternative approaches.',
        'Save concise exam takeaways in the Revision Vault for rapid recall.',
      ],
      formulas: ['Decision Lens: Correctness + Simplicity + Trade-offs'],
      quiz: [
        {
          question: 'What best distinguishes pro-level mastery from beginner familiarity?',
          options: [
            'Knowing longer words',
            'Understanding trade-offs, edge cases, and when to choose alternatives',
            'Only solving easy textbook exercises',
            'Never questioning assumptions',
          ],
          correctIndex: 1,
          explanation:
            'Pros recognize constraints, failure modes, and alternatives — not just the happy path.',
        },
      ],
    },
  ]
}

function buildMockFollowUpReply(
  course: Course,
  step: TutorStep,
  userQuestion: string,
): string {
  const q = userQuestion.toLowerCase()

  if (q.includes('example') || q.includes('analogy') || q.includes('real world')) {
    return (
      `Let’s ground "${step.title}" in another concrete example:\n\n` +
      `• Core idea: ${step.summary}\n` +
      `• Think about a small everyday scenario with 2 or 3 items first — trace what happens step by step before scaling up.\n` +
      (step.formulas[0]
        ? `• Rule to match it with: ${step.formulas[0]}\n\n`
        : '\n') +
      `Does that picture feel clearer? Try explaining one case back to me in your own words!`
    )
  }

  if (q.includes('simple') || q.includes('eli5') || q.includes('scratch') || q.includes('confused')) {
    return (
      `No worries at all — let’s strip away the fancy wording for "${step.title}".\n\n` +
      `All you really need right now is this one sentence:\n"${step.objective}"\n\n` +
      `Key anchor: ${step.keyTakeaways[0]}\n\n` +
      `Which single word or part still feels fuzzy? Tell me and we’ll zoom right in on it.`
    )
  }

  if (q.includes('formula') || q.includes('rule') || q.includes('syntax') || q.includes('formal')) {
    const formulaList =
      step.formulas.length > 0
        ? step.formulas.map((f) => `• ${f}`).join('\n')
        : '• Focus on the structural invariant rather than memorizing a formula.'
    return (
      `Here are the crisp formal rules for "${step.title}" (${course.topic}):\n\n` +
      `${formulaList}\n\n` +
      `Why it matters: ${step.keyTakeaways[0]}\n\n` +
      `Ready to test this rule with the mini-quiz below?`
    )
  }

  if (q.includes('mistake') || q.includes('trap') || q.includes('error') || q.includes('pitfall')) {
    return (
      `Great question! Most learners trip on "${step.title}" in two predictable ways:\n` +
      `• Jumping straight to formulas without checking the basic rule: "${step.keyTakeaways[0]}"\n` +
      `• Skipping a quick sanity check on a tiny example or boundary case.\n\n` +
      `Quick habit: Always pause and verify your answer against ${step.formulas[0] ?? 'the core invariant'}. Want to try a quick check question?`
    )
  }

  if (q.includes('summary') || q.includes('tldr') || q.includes('recap') || q.includes('takeaway')) {
    const points = step.keyTakeaways.map((t) => `• ${t}`).join('\n')
    return (
      `Quick recap for "${step.title}":\n\n${points}\n\n` +
      `When you click "Mark Mastered", these takeaways and formulas save straight into your Revision Vault!`
    )
  }

  return (
    `Great follow-up on "${step.title}" (${course.topic})!\n\n` +
    `Let’s connect your question back to the core objective: ${step.objective}\n\n` +
    `Keep this key idea in mind:\n• ${step.keyTakeaways[0]}\n` +
    (step.keyTakeaways[1] ? `• ${step.keyTakeaways[1]}\n` : '') +
    (step.formulas[0] ? `• Rule: ${step.formulas[0]}\n\n` : '\n') +
    `Try asking for "another example", "explain simpler", "formal rule", or "common mistakes" — or jump into the mini-quiz whenever you're ready!`
  )
}

export async function generateCourseRoadmap(
  topic: string,
  subject: SubjectTag,
): Promise<Course> {
  const cleanTopic = topic.trim()
  let blueprints: StepBlueprint[] | null = null
  let description = `Structured Zero-to-Pro roadmap for ${cleanTopic} (${subject}).`

  if (isGeminiConfigured()) {
    try {
      const prompt = `Create a structured 4-step Zero-to-Pro prerequisite learning roadmap for the topic "${cleanTopic}" in the subject "${subject}".
Return ONLY valid JSON matching this exact schema:
{
  "description": "Short 1-sentence course overview",
  "steps": [
    {
      "title": "Short step title",
      "summary": "1 concise line explaining the step",
      "objective": "1 clear learning outcome",
      "lesson": "Step-by-step Socratic teaching explanation using a concrete real-world example BEFORE stating formal rules. Use newline bullets with '• ' for clarity. Keep it concise (120-200 words).",
      "keyTakeaways": ["3 concise exam-ready bullet takeaways"],
      "formulas": ["1 to 3 concise formulas, invariants, or rules"],
      "quiz": [
        {
          "question": "Understanding-check multiple choice question",
          "options": ["Option A", "Option B", "Option C", "Option D"],
          "correctIndex": 0,
          "explanation": "Brief explanation of why the correct option is right"
        }
      ]
    }
  ]
}
Provide exactly 4 progressive steps from foundational prerequisites to pro mastery, and 1 to 2 quiz questions per step.`

      const raw = await callGemini(prompt, {
        json: true,
        temperature: 0.4,
        systemInstruction:
          'You are an encouraging, crystal-clear Zero-to-Pro Socratic personal teacher. Always ground concepts in real-world analogies before formal definitions.',
      })

      if (raw) {
        const parsed = JSON.parse(stripJsonFences(raw)) as {
          description?: unknown
          steps?: unknown
        }
        if (
          Array.isArray(parsed.steps) &&
          parsed.steps.length >= 2 &&
          parsed.steps.every(isValidBlueprint)
        ) {
          blueprints = parsed.steps.slice(0, 6)
          if (typeof parsed.description === 'string' && parsed.description.trim()) {
            description = parsed.description.trim()
          }
        }
      }
    } catch (error) {
      console.warn('Gemini roadmap generation failed, using demo fallback:', error)
    }
  } else {
    await new Promise((resolve) => setTimeout(resolve, 220))
  }

  const finalBlueprints = blueprints ?? buildMockBlueprints(cleanTopic, subject)
  const now = new Date().toISOString()
  const courseId = makeId('course')

  const steps: TutorStep[] = finalBlueprints.map((bp, idx) => {
    const stepId = `${courseId}-step-${idx + 1}`
    const quiz: QuizQuestion[] = bp.quiz.map((q, qIdx) => ({
      id: `${stepId}-q-${qIdx + 1}`,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    }))
    return {
      id: stepId,
      order: idx + 1,
      title: bp.title,
      summary: bp.summary,
      objective: bp.objective,
      keyTakeaways: bp.keyTakeaways,
      formulas: bp.formulas,
      quiz,
      messages: [
        {
          id: makeId('msg'),
          role: 'tutor',
          kind: 'lesson',
          timestamp: now,
          content: bp.lesson,
        },
      ],
      status: idx === 0 ? 'active' : 'locked',
      quizPassed: false,
    }
  })

  return {
    id: courseId,
    topic: cleanTopic,
    subject,
    description,
    createdAt: now,
    updatedAt: now,
    activeStepId: steps[0].id,
    steps,
  }
}

export async function generateFollowUpReply(
  course: Course,
  step: TutorStep,
  userQuestion: string,
): Promise<string> {
  if (isGeminiConfigured()) {
    try {
      const recentHistory = step.messages
        .slice(-6)
        .map((m) => `${m.role === 'tutor' ? 'Tutor' : 'Student'}: ${m.content}`)
        .join('\n\n')

      const prompt = `Course: ${course.topic} (${course.subject})
Active Step ${step.order}: ${step.title}
Goal: ${step.objective}
Rules/Formulas: ${step.formulas.join('; ')}

Recent conversation:
${recentHistory}

Student question: ${userQuestion}

Respond clearly as a Socratic personal teacher: use a concrete real-world example first, explain step by step without jargon overload, format bullets with '• ', keep it concise (under 180 words), and end with one gentle check-in question.`

      const reply = await callGemini(prompt, {
        temperature: 0.5,
        systemInstruction:
          'You are a supportive Zero-to-Pro Socratic tutor. Be concise, practical, and crystal clear.',
      })

      if (reply) return reply
    } catch (error) {
      console.warn('Gemini follow-up failed, using demo fallback:', error)
    }
  } else {
    await new Promise((resolve) => setTimeout(resolve, 180))
  }

  return buildMockFollowUpReply(course, step, userQuestion)
}

export async function generateRevisionSummary(
  course: Course,
  step: TutorStep,
): Promise<{ takeaways: string[]; formulas: string[] }> {
  if (isGeminiConfigured()) {
    try {
      const prompt = `Create a concise exam-ready Revision Vault summary card for:
Course: ${course.topic} (${course.subject})
Step: ${step.title}
Objective: ${step.objective}
Existing notes: ${step.keyTakeaways.join(' | ')}
Existing formulas: ${step.formulas.join(' | ')}

Return ONLY valid JSON:
{
  "takeaways": ["3 crisp high-yield bullet points for fast revision"],
  "formulas": ["1 to 3 concise formulas, rules, or syntax snippets"]
}`

      const raw = await callGemini(prompt, {
        json: true,
        temperature: 0.2,
      })

      if (raw) {
        const parsed = JSON.parse(stripJsonFences(raw)) as {
          takeaways?: unknown
          formulas?: unknown
        }
        const takeaways = Array.isArray(parsed.takeaways)
          ? parsed.takeaways.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : []
        const formulas = Array.isArray(parsed.formulas)
          ? parsed.formulas.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : []
        if (takeaways.length > 0) {
          return {
            takeaways: takeaways.slice(0, 4),
            formulas: formulas.length > 0 ? formulas.slice(0, 4) : step.formulas,
          }
        }
      }
    } catch (error) {
      console.warn('Gemini revision summary failed, using step takeaways:', error)
    }
  }

  return {
    takeaways: step.keyTakeaways,
    formulas: step.formulas,
  }
}
