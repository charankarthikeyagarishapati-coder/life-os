import type { Course, SubjectTag } from '../types/tutor'

export const SUBJECT_TAGS: SubjectTag[] = [
  'Math',
  'DSA',
  'Backend Dev',
  'Probability & Stats',
  'General',
]

export const SUBJECT_BADGE_CLASSES: Record<SubjectTag, string> = {
  Math: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  DSA: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  'Backend Dev': 'border-violet-400/40 bg-violet-500/15 text-violet-200',
  'Probability & Stats': 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  General: 'border-slate-500/50 bg-slate-700/40 text-slate-100',
}

export const QUICK_TOPIC_SUGGESTIONS: Array<{
  topic: string
  subject: SubjectTag
}> = [
  { topic: 'REST API Design', subject: 'Backend Dev' },
  { topic: 'Bayes Theorem', subject: 'Probability & Stats' },
  { topic: 'Dynamic Programming', subject: 'DSA' },
  { topic: 'Linear Algebra Basics', subject: 'Math' },
]

export function createSeedCourses(): Course[] {
  const now = new Date().toISOString()

  return [
    {
      id: 'course-multiplication',
      topic: 'Multiplication',
      subject: 'Math',
      description:
        'Go from simple repeated addition to confident multi-digit mental and written multiplication.',
      createdAt: now,
      updatedAt: now,
      activeStepId: 'mult-step-1',
      steps: [
        {
          id: 'mult-step-1',
          order: 1,
          title: 'Basic Addition',
          summary: 'Understand multiplication as fast repeated addition of equal groups.',
          objective:
            'See equal-sized groups in everyday life and convert repeated addition into multiplication.',
          keyTakeaways: [
            'Multiplication is simply repeated addition of the same number.',
            'Order does not change the total: 3 groups of 4 equals 4 groups of 3.',
            'Zero groups of anything always equals 0.',
          ],
          formulas: [
            'a × b = a + a + ... + a (b times)',
            'a × b = b × a (Commutative Property)',
          ],
          quiz: [
            {
              id: 'mult-1-q1',
              question:
                'You buy 4 boxes of pencils and each box has 3 pencils. Which repeated addition matches this?',
              options: [
                '4 + 3',
                '3 + 3 + 3 + 3',
                '4 + 4 + 4 + 4',
                '3 × 3 × 3 × 3',
              ],
              correctIndex: 1,
              explanation:
                '4 boxes with 3 pencils each means adding 3 four times: 3 + 3 + 3 + 3 = 12.',
            },
            {
              id: 'mult-1-q2',
              question: 'If 5 × 6 = 30, what is 6 × 5?',
              options: ['25', '30', '35', '36'],
              correctIndex: 1,
              explanation:
                'Because multiplication is commutative (a × b = b × a), 6 × 5 is also 30.',
            },
          ],
          messages: [
            {
              id: 'mult-1-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Welcome! Before memorizing a single rule, let’s feel what multiplication actually is.\n\nImagine ordering 3 plates of momos for your friends. Each plate has 6 momos. How many momos total?\n• Adding one plate at a time: 6 + 6 + 6 = 18\n• Shortcut notation: 3 × 6 = 18\n\nFormal Rule:\na × b means "add a together b times" (or b together a times). That means 3 × 6 and 6 × 3 both equal 18 — just like 3 rows of 6 chairs equals 6 rows of 3 chairs.\n\nAsk me anything below if you want another example, or run the quick "Check My Understanding" quiz to unlock Step 2!',
            },
          ],
          status: 'active',
          quizPassed: false,
        },
        {
          id: 'mult-step-2',
          order: 2,
          title: 'Multiplication Tables',
          summary: 'Spot skip-counting patterns in tables from 2 to 10 so recall feels effortless.',
          objective:
            'Recognize doubling, 5s, 9s, and 10s patterns instead of brute-force memorizing.',
          keyTakeaways: [
            'The 4s table is double the 2s table; the 8s table is double the 4s.',
            'Products of 5 always end in 0 or 5.',
            'For 9 × n (1 to 9), the digits add up to 9 and the tens digit is n - 1.',
          ],
          formulas: ['4 × n = 2 × (2 × n)', '9 × n = (10 × n) - n'],
          quiz: [
            {
              id: 'mult-2-q1',
              question: 'Using the 9s shortcut (10 × n − n), what is 9 × 7?',
              options: ['56', '63', '64', '72'],
              correctIndex: 1,
              explanation: '10 × 7 = 70, then subtract 7 to get 63 (and 6 + 3 = 9!).',
            },
            {
              id: 'mult-2-q2',
              question: 'If you know 2 × 8 = 16, what quick trick gives 4 × 8?',
              options: ['Add 4', 'Double 16 to get 32', 'Multiply 16 by 10', 'Subtract 8'],
              correctIndex: 1,
              explanation: '4 is double 2, so 4 × 8 = 2 × (2 × 8) = 2 × 16 = 32.',
            },
          ],
          messages: [
            {
              id: 'mult-2-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Great job reaching Step 2! Instead of memorizing 100 facts blindly, pros use shortcuts.\n\nThink of money in your wallet:\n• Counting ₹5 notes? Answers always bounce between 5 and 0: 5, 10, 15, 20.\n• Counting ₹10 notes? Just append a zero: 10 × 7 = 70.\n• Need ₹9 × 7? Think "seven ₹10 notes minus seven ₹1 coins" → 70 − 7 = 63.\n\nFormal Rule:\n4 × n = double(2 × n) and 9 × n = 10n − n. You already know half the table just by doubling and subtracting!\n\nTry the mini-quiz below or ask for another table trick.',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
        {
          id: 'mult-step-3',
          order: 3,
          title: 'Single-Digit Multiplication',
          summary: 'Multiply larger numbers by one digit using place-value splitting.',
          objective:
            'Break 2- or 3-digit numbers into tens and ones to multiply cleanly in your head.',
          keyTakeaways: [
            'Split any big number into tens and ones before multiplying.',
            'Multiply each chunk separately, then add the partial results.',
            'This is the distributive property in action.',
          ],
          formulas: ['a × (b + c) = (a × b) + (a × c)'],
          quiz: [
            {
              id: 'mult-3-q1',
              question: 'To compute 24 × 6 mentally, which split works best?',
              options: [
                '(20 × 6) + (4 × 6)',
                '(20 + 6) × 4',
                '24 + 6',
                '(2 × 6) + (4 × 6)',
              ],
              correctIndex: 0,
              explanation:
                '24 = 20 + 4, so 24 × 6 = (20 × 6) + (4 × 6) = 120 + 24 = 144.',
            },
            {
              id: 'mult-3-q2',
              question: 'What is 35 × 4?',
              options: ['120', '130', '140', '150'],
              correctIndex: 2,
              explanation: '(30 × 4) + (5 × 4) = 120 + 20 = 140.',
            },
          ],
          messages: [
            {
              id: 'mult-3-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Now let’s scale up! Suppose 6 friends each chip in ₹24 for a snack order. Don’t grab a calculator yet.\n\nSplit ₹24 into a ₹20 note and four ₹1 coins:\n• 6 × ₹20 = ₹120\n• 6 × ₹4 = ₹24\n• Total = ₹120 + ₹24 = ₹144\n\nFormal Rule (Distributive Property):\na × (b + c) = (a × b) + (a × c).\n\nTest yourself with the mini-quiz below or ask me to walk through a 3-digit example!',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
        {
          id: 'mult-step-4',
          order: 4,
          title: 'Multi-Digit Multiplication',
          summary: 'Master the area model and standard algorithm for multiplying any two numbers.',
          objective:
            'Combine partial products accurately to multiply two-digit by two-digit numbers and beyond.',
          keyTakeaways: [
            'The area model breaks (a + b)(c + d) into four simple rectangles.',
            'In the standard algorithm, shift the tens row left by one zero (place holder).',
            'Always estimate first (e.g., 23 × 19 ≈ 20 × 20 = 400) to catch place-value mistakes.',
          ],
          formulas: [
            '(a + b)(c + d) = ac + ad + bc + bd',
            'Estimate check: round both numbers to nearest 10',
          ],
          quiz: [
            {
              id: 'mult-4-q1',
              question: 'In 23 × 14, what are the four partial products of (20 + 3)(10 + 4)?',
              options: [
                '200, 80, 30, 12',
                '20, 80, 30, 12',
                '200, 40, 30, 7',
                '230, 12, 8, 4',
              ],
              correctIndex: 0,
              explanation:
                '20×10=200, 20×4=80, 3×10=30, 3×4=12. Adding them gives 322!',
            },
            {
              id: 'mult-4-q2',
              question: 'Which quick estimate best checks 48 × 21?',
              options: ['About 100', 'About 500', 'About 1,000', 'About 10,000'],
              correctIndex: 2,
              explanation:
                'Rounding to 50 × 20 gives 1,000 (exact answer is 1,008). Estimating catches errors fast!',
            },
          ],
          messages: [
            {
              id: 'mult-4-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Final step — pro level! Imagine tiling a room that is 23 feet by 14 feet.\n\nSplit it into 4 smaller rectangles:\n• 20 × 10 = 200\n• 20 × 4 = 80\n• 3 × 10 = 30\n• 3 × 4 = 12\nAdd all four: 200 + 80 + 30 + 12 = 322 sq ft.\n\nFormal Rule:\n(a + b)(c + d) = ac + ad + bc + bd. That is also why the standard vertical method puts a 0 placeholder on the second row — it multiplies by the tens digit (10, not 1).\n\nComplete the final quiz and mark this step Mastered to finish Multiplication!',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
      ],
    },
    {
      id: 'course-binary-trees',
      topic: 'Binary Trees',
      subject: 'DSA',
      description:
        'Build rock-solid intuition from hierarchical nodes to traversals, BSTs, and balanced trees.',
      createdAt: now,
      updatedAt: now,
      activeStepId: 'bt-step-1',
      steps: [
        {
          id: 'bt-step-1',
          order: 1,
          title: 'Nodes, Edges & Hierarchy',
          summary: 'Understand roots, parents, children, leaves, height, and why each node has at most 2 children.',
          objective:
            'Map real-world hierarchies to binary tree vocabulary and basic structural rules.',
          keyTakeaways: [
            'Every node in a binary tree has at most two children: left and right.',
            'The topmost node with no parent is the root; nodes with no children are leaves.',
            'A tree with N nodes always has exactly N − 1 edges.',
          ],
          formulas: [
            'Edges = N − 1',
            'Max nodes at level L (0-indexed) = 2^L',
          ],
          quiz: [
            {
              id: 'bt-1-q1',
              question: 'If a binary tree has 7 nodes, how many edges connect them?',
              options: ['5', '6', '7', '14'],
              correctIndex: 1,
              explanation: 'Every node except the root has exactly 1 incoming edge: 7 − 1 = 6 edges.',
            },
            {
              id: 'bt-1-q2',
              question: 'What do we call a node that has NO children?',
              options: ['Root', 'Parent', 'Leaf', 'Subtree'],
              correctIndex: 2,
              explanation: 'A node with zero children (left = null and right = null) is a leaf node.',
            },
          ],
          messages: [
            {
              id: 'bt-1-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Welcome to Binary Trees! Think of a knockout sports tournament bracket (or a family decision chart where every question has only YES / NO).\n\n• Root = the championship match (top node, no parent)\n• Children = the two feeder nodes (`left` and `right`)\n• Leaves = the starting teams with no sub-nodes below them\n\nFormal Definition:\nA Binary Tree is a hierarchical structure where every node holds a value plus at most two pointers (`left`, `right`). With N nodes, there are always N − 1 edges and zero cycles.\n\nAsk a follow-up below or take the mini-quiz to unlock Tree Traversals!',
            },
          ],
          status: 'active',
          quizPassed: false,
        },
        {
          id: 'bt-step-2',
          order: 2,
          title: 'Tree Traversals (DFS & BFS)',
          summary: 'Visit every node systematically using Inorder, Preorder, Postorder, and Level-Order.',
          objective:
            'Choose the right traversal order for printing, copying, deleting, or finding shortest depth.',
          keyTakeaways: [
            'DFS explores deep first (recursion/stack): Preorder (Root-L-R), Inorder (L-Root-R), Postorder (L-R-Root).',
            'BFS explores level by level using a Queue.',
            'Visiting every node once takes O(N) time.',
          ],
          formulas: [
            'Time Complexity: O(N)',
            'Space: O(H) for DFS stack, O(W) for BFS queue',
          ],
          quiz: [
            {
              id: 'bt-2-q1',
              question: 'Which data structure powers Level-Order (BFS) traversal?',
              options: ['Stack', 'Queue (FIFO)', 'Hash Set', 'Min-Heap'],
              correctIndex: 1,
              explanation:
                'A FIFO Queue ensures we finish visiting all nodes at depth d before moving to depth d + 1.',
            },
            {
              id: 'bt-2-q2',
              question: 'In Preorder traversal, when is the root node processed?',
              options: [
                'Before left and right subtrees',
                'Between left and right subtrees',
                'After both subtrees',
                'Only for leaf nodes',
              ],
              correctIndex: 0,
              explanation: 'Preorder visits Root first, then Left, then Right (R-L-R).',
            },
          ],
          messages: [
            {
              id: 'bt-2-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Imagine searching a folder tree on your laptop.\n• DFS = dive all the way into one folder before backing out to the next.\n• BFS = check every folder on the Desktop first, then step one level deeper everywhere.\n\nThe 3 DFS orders only differ by WHEN you read the current node:\n• Preorder: Node → Left → Right (great for copying/serializing)\n• Inorder: Left → Node → Right (gives sorted order on a BST!)\n• Postorder: Left → Right → Node (great for safely deleting children first)\n\nAll traversals touch each node once: O(N) time.',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
        {
          id: 'bt-step-3',
          order: 3,
          title: 'Binary Search Trees (BST)',
          summary: 'Add an ordering rule to slash search time from linear scans to binary cuts.',
          objective:
            'Apply the BST invariant for search, insertion, and identifying sorted Inorder output.',
          keyTakeaways: [
            'Every value in the left subtree is strictly smaller than the node; right subtree values are larger.',
            'Each comparison discards half of a balanced BST.',
            'Inorder traversal of a valid BST always produces sorted ascending values.',
          ],
          formulas: [
            'Left < Root < Right',
            'Search / Insert: O(log N) balanced, O(N) skewed',
          ],
          quiz: [
            {
              id: 'bt-3-q1',
              question: 'Which traversal of a Binary Search Tree yields elements in sorted order?',
              options: ['Preorder', 'Inorder', 'Postorder', 'Level-Order'],
              correctIndex: 1,
              explanation:
                'Inorder visits Left (smaller), then Root, then Right (larger) — always sorted!',
            },
            {
              id: 'bt-3-q2',
              question: 'What happens if you insert 1, 2, 3, 4, 5 in sorted order into a plain BST?',
              options: [
                'It stays perfectly balanced',
                'It skews into a linked list with O(N) height',
                'Insertion fails automatically',
                'Height stays log2(5)',
              ],
              correctIndex: 1,
              explanation:
                'Every new number goes right, producing a degenerate right-skewed chain of height N.',
            },
          ],
          messages: [
            {
              id: 'bt-3-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'Think of guessing a secret number between 1 and 100. Asking "higher or lower?" cuts the search space in half every guess.\n\nA Binary Search Tree bakes that exact rule into the tree:\n• Everything in the LEFT subtree < Node\n• Everything in the RIGHT subtree > Node\n\nWhen balanced, finding 1 item among 1,000,000 takes only ~20 comparisons (log₂ 1,000,000 ≈ 20)!\n\nTry the mini-quiz — notice the trap question about inserting sorted numbers!',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
        {
          id: 'bt-step-4',
          order: 4,
          title: 'Balanced Trees & Complexity',
          summary: 'Prevent worst-case skew using height balance concepts (AVL / Red-Black intuition).',
          objective:
            'Explain why self-balancing rotations guarantee O(log N) performance in real databases.',
          keyTakeaways: [
            'Height H drives all core BST costs: O(H).',
            'AVL trees keep |height(L) − height(R)| ≤ 1 at every node via rotations.',
            'Real-world indexes (databases, TreeMap, C++ std::map) rely on balanced trees for predictable O(log N).',
          ],
          formulas: [
            'Balance Factor = height(Left) − height(Right)',
            'Balanced Height: H = O(log N)',
          ],
          quiz: [
            {
              id: 'bt-4-q1',
              question: 'Why do AVL and Red-Black trees perform rotations during insertions?',
              options: [
                'To convert the tree into a hash table',
                'To keep tree height O(log N) and prevent skewed O(N) lookups',
                'To remove all leaf nodes',
                'To increase memory usage',
              ],
              correctIndex: 1,
              explanation:
                'Rotations preserve the BST ordering while flattening overly tall branches so lookups stay fast.',
            },
            {
              id: 'bt-4-q2',
              question: 'For an AVL tree, which balance factor indicates the node needs rebalancing?',
              options: ['-1', '0', '1', '2'],
              correctIndex: 3,
              explanation:
                'AVL nodes are balanced only when balance factor is -1, 0, or +1. A factor of ±2 triggers a rotation.',
            },
          ],
          messages: [
            {
              id: 'bt-4-msg-1',
              role: 'tutor',
              kind: 'lesson',
              timestamp: now,
              content:
                'You made it to the pro step! Remember how inserting sorted numbers turned a BST into a slow chain?\n\nImagine a bookshelf where one side holds 50 books and the other holds 0 — it tips over! Self-balancing trees (AVL, Red-Black) check tilt after updates and perform quick local rotations to keep left and right sides nearly equal height.\n\nFormal Guarantee:\nBalance Factor = height(L) − height(R). Keeping |BF| ≤ 1 keeps height H = O(log N), giving rock-solid O(log N) search, insert, and delete.\n\nPass the final quiz to earn full mastery of Binary Trees!',
            },
          ],
          status: 'locked',
          quizPassed: false,
        },
      ],
    },
  ]
}
