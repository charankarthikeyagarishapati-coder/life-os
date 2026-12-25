import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error' })

try {
  const {
    advanceVocabMastery,
    analyzeFillersAndPace,
    buildHighlightedTranscriptSegments,
    computeCompositeScore,
    extractActionItemsSafe,
    mergeVocabBankItem,
    validateStudioJson,
  } = await server.ssrLoadModule('/src/utils/studioHelpers.ts')

  // 1. analyzeFillersAndPace(): exact filler counts, indices, WPM, vague words, durationSec=0 safety
  const sample = 'Um, I actually think this movie is very good, you know, basically really nice.'
  const analysis = analyzeFillersAndPace(sample, 30)
  assert.equal(analysis.fillerCountsByWord.um, 1)
  assert.equal(analysis.fillerCountsByWord.actually, 1)
  assert.equal(analysis.fillerCountsByWord['you know'], 1)
  assert.equal(analysis.fillerCountsByWord.basically, 1)
  assert.equal(analysis.fillerCount, 4)
  assert.equal(analysis.vagueCountsByWord.very, 1)
  assert.equal(analysis.vagueCountsByWord.good, 1)
  assert.equal(analysis.vagueCountsByWord.really, 1)
  assert.equal(analysis.vagueCountsByWord.nice, 1)
  assert.equal(analysis.vagueWordCount, 4)
  assert.equal(analysis.wpm, Math.round((analysis.wordCount / 30) * 60))
  for (const hit of analysis.fillerHits) {
    assert.equal(sample.slice(hit.start, hit.end).toLowerCase(), hit.word)
  }

  // durationSec = 0 safety
  const zeroDur = analyzeFillersAndPace('Hello world.', 0)
  assert.equal(zeroDur.wpm, 0)
  assert.equal(zeroDur.fillersPerMin, 0)

  // 2. computeCompositeScore(): clamping & normalization
  assert.equal(
    computeCompositeScore({
      clarity: 150, // clamped to 100
      grammar: -20, // clamped to 0
      fluency: 80,
      vocabulary: 80,
      presence: 80,
      structure: 80,
    }),
    70, // (100+0+80*4)/6 = 420/6 = 70
  )

  // 3. buildHighlightedTranscriptSegments(): zero overlaps & exact reconstructed text
  const issues = [
    {
      id: 'u1',
      youSaid: 'this movie is very good',
      naturalEveryday: 'this film is gripping',
      proReady: 'the screenplay maintains strong tension',
      why: 'Use specific adjectives',
    },
    // Deliberately overlapping span with 'um' filler to confirm no overlap/duplication
    {
      id: 'u2',
      youSaid: 'Um, I actually',
      naturalEveryday: 'I honestly',
      proReady: 'I believe',
      why: 'Drop fillers',
    },
  ]
  const segments = buildHighlightedTranscriptSegments(sample, analysis.fillerHits, issues)
  assert.equal(
    segments.map((s) => s.text).join(''),
    sample,
    'Reconstructed transcript from segments must match original character-for-character',
  )
  assert.ok(segments.some((s) => s.kind === 'filler'))
  assert.ok(segments.some((s) => s.kind === 'issue' && s.upgradeId === 'u1'))

  // 4. mergeVocabBankItem() deduplication, seenCount increment, and spaced repetition advance
  const today = '2026-12-25'
  const baseItem = {
    itemType: 'mistake',
    original: 'I am having one doubt',
    improved: 'I have a quick question',
    explanation: 'Use "have a question".',
    exampleSentence: 'I have a quick question about React.',
  }
  const list1 = mergeVocabBankItem([], baseItem, today)
  assert.equal(list1.length, 1)
  assert.equal(list1[0].seenCount, 1)
  assert.equal(list1[0].nextReviewDate, '2026-12-26') // +1d

  const list2 = mergeVocabBankItem(
    list1,
    { ...baseItem, original: 'i am having ONE doubt' },
    today,
  )
  assert.equal(list2.length, 1, 'Case-insensitive duplicate must merge')
  assert.equal(list2[0].seenCount, 2, 'seenCount must increment')

  const s1 = advanceVocabMastery(list2[0], true, today)
  assert.equal(s1.reviewStage, 1)
  assert.equal(s1.nextReviewDate, '2026-12-28') // +3d
  const s2 = advanceVocabMastery(s1, true, today)
  assert.equal(s2.reviewStage, 2)
  assert.equal(s2.nextReviewDate, '2027-01-01') // +7d
  const s3 = advanceVocabMastery(s2, true, today)
  assert.equal(s3.reviewStage, 3)
  assert.equal(s3.nextReviewDate, '2027-01-08') // +14d
  const sMastered = advanceVocabMastery(s3, true, today)
  assert.equal(sMastered.mastered, true)

  // 5. validateStudioJson() & extractActionItemsSafe(): partial/malformed AI output never throws
  const defaults = { polishedContent: 'fallback', actionItems: [] }
  assert.deepEqual(validateStudioJson('NOT JSON {{{', defaults), defaults)
  assert.deepEqual(
    validateStudioJson('```json\n{"polishedContent":"Clean"}\n```', defaults),
    { polishedContent: 'Clean', actionItems: [] },
  )
  assert.equal(extractActionItemsSafe(['Call mom', { text: 'Revise DBMS' }, null, 42]).length, 2)

  console.log('ALL STUDIO VERIFICATION CHECKS PASSED (5/5)!')
} finally {
  await server.close()
}
