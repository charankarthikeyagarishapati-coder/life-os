export interface StudioTopicPack {
  id: string
  category: string
  title: string
  prompt: string
  prepHint: {
    point: string
    reason: string
    example: string
    takeaway: string
  }
}

export const NOTE_TAGS = [
  'Reflection',
  'Win',
  'Idea',
  'College',
  'Tech',
  'Cinema',
  'Blocker',
] as const

export const VLOG_PROMPTS = [
  'What was the single best win of my day, and what slowed me down?',
  'Explain one concept I learned today as if talking to a friend.',
  'Review a movie scene or Telugu film I watched recently — why did it work?',
  'Walk through what I plan to finish in my next 90-minute focus block.',
]

export const TOPIC_PACKS: StudioTopicPack[] = [
  {
    id: 'cinema-review',
    category: 'Telugu Cinema & Storytelling',
    title: 'Story vs. Star Power',
    prompt: 'In 60 seconds, explain whether strong writing or star power matters more for a pan-India Telugu film today.',
    prepHint: {
      point: 'State your clear view in one line.',
      reason: 'Explain why word-of-mouth or theatrical pull wins.',
      example: 'Name one recent release or OTT turnaround.',
      takeaway: 'Wrap up with one punchy line.',
    },
  },
  {
    id: 'cinema-ott',
    category: 'Telugu Cinema & Storytelling',
    title: 'OTT Release Windows',
    prompt: 'Should big-budget regional films wait 8 weeks before hitting OTT platforms? Give a balanced take.',
    prepHint: {
      point: 'Take a stance on the ideal OTT gap.',
      reason: 'Compare theater collections vs. home audience reach.',
      example: 'Reference a movie that benefited from repeat viewing.',
      takeaway: 'Conclude on what helps both fans and producers.',
    },
  },
  {
    id: 'tech-demo',
    category: 'Tech & Project Demos',
    title: 'Demo LifeOS in 60s',
    prompt: 'Pitch the best feature of LifeOS to a recruiter or hackathon judge without using jargon.',
    prepHint: {
      point: 'Hook with the problem it solves.',
      reason: 'Explain your core architectural choice.',
      example: 'Give one concrete user workflow (CSV/PDF or Tutor).',
      takeaway: 'Share the measurable impact.',
    },
  },
  {
    id: 'tech-tradeoff',
    category: 'Tech & Project Demos',
    title: 'Architecture Trade-Off',
    prompt: 'Describe a technical trade-off you made (e.g., local IndexedDB vs. cloud video storage) and why.',
    prepHint: {
      point: 'Name the decision clearly.',
      reason: 'Mention cost, speed, privacy, or limits.',
      example: 'Describe what happens for a real user.',
      takeaway: 'Note what you would change at 10× scale.',
    },
  },
  {
    id: 'college-viva',
    category: 'College, Seminars & Viva',
    title: 'Handle a Tough Question',
    prompt: 'A professor asks a viva question you only half know. Answer calmly and honestly while showing your thinking.',
    prepHint: {
      point: 'Acknowledge the core concept clearly.',
      reason: 'Walk through what you do know logically.',
      example: 'Give a simple concrete case.',
      takeaway: 'State how you would verify the missing detail.',
    },
  },
  {
    id: 'hr-intro',
    category: 'Interviews & HR',
    title: 'Tell Me About Yourself',
    prompt: 'Give a crisp, confident 60-second introduction covering who you are, what you build, and where you want to grow.',
    prepHint: {
      point: 'Present identity & focus area.',
      reason: 'Highlight 1–2 strengths backed by action.',
      example: 'Briefly mention a standout project.',
      takeaway: 'Connect directly to the role.',
    },
  },
  {
    id: 'daily-disagree',
    category: 'Daily Real-Life English',
    title: 'Polite Disagreement',
    prompt: 'A friend recommends skipping planning and just improvising the day. Disagree warmly and share your view.',
    prepHint: {
      point: 'Validate their perspective first.',
      reason: 'Offer your counter-point calmly.',
      example: 'Share one day when planning saved time.',
      takeaway: 'Suggest a practical middle ground.',
    },
  },
]
