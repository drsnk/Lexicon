export type BuddyTipCategory =
  | 'motivation'
  | 'retention'
  | 'recovery'
  | 'milestone'
  | 'break'
  | 'eye'
  | 'hydration'
  | 'posture';

export interface BuddyMessage {
  id: string;
  category: BuddyTipCategory;
  title: string;
  body: string;
}

export const BUDDY_MESSAGES: BuddyMessage[] = [
  // Motivation
  {
    id: 'mot-1',
    category: 'motivation',
    title: 'Steady progress',
    body: 'Small, focused blocks beat cramming every time. One card at a time is plenty.',
  },
  {
    id: 'mot-2',
    category: 'motivation',
    title: 'Showing up counts',
    body: 'You’re already doing the hardest part — sitting down and actively engaging with the material.',
  },
  {
    id: 'mot-3',
    category: 'motivation',
    title: 'Effort builds memory',
    body: 'When recall feels slightly tough, that friction is literally your memory getting stronger.',
  },
  {
    id: 'mot-4',
    category: 'motivation',
    title: 'Keep your pace',
    body: 'Calm accuracy beats rushing through cards. Read the prompt fully before flipping.',
  },
  {
    id: 'mot-5',
    category: 'motivation',
    title: 'Quiet momentum',
    body: 'Even ten minutes of honest active recall today saves an hour of re-reading next week.',
  },
  {
    id: 'mot-6',
    category: 'motivation',
    title: 'Trust the review loop',
    body: 'Spacing reviews out feels slow at first, then suddenly everything starts clicking together.',
  },

  // Retention science
  {
    id: 'ret-1',
    category: 'retention',
    title: 'Test before peeking',
    body: 'Try saying or picturing the answer for 3 full seconds before revealing it — that boosts recall.',
  },
  {
    id: 'ret-2',
    category: 'retention',
    title: 'Link it to something known',
    body: 'Connect a tricky fact to a patient case, mental image, or everyday analogy to lock it in.',
  },
  {
    id: 'ret-3',
    category: 'retention',
    title: 'Mix up your topics',
    body: 'Interleaving two related decks helps your brain learn when to apply each concept, not just memorize.',
  },
  {
    id: 'ret-4',
    category: 'retention',
    title: 'Split heavy cards',
    body: 'If a card has three separate facts, break it into focused one-idea prompts or cloze blanks.',
  },
  {
    id: 'ret-5',
    category: 'retention',
    title: 'Explain it simply',
    body: 'If you can explain an answer in one plain sentence, you actually understand it.',
  },
  {
    id: 'ret-6',
    category: 'retention',
    title: 'Sleep locks it in',
    body: 'A solid night of sleep consolidates what you reviewed today — plan your toughest deck earlier.',
  },
  {
    id: 'ret-7',
    category: 'retention',
    title: 'Active over passive',
    body: 'Highlighting feels productive, but closing the page and recalling one takeaway teaches far more.',
  },
  {
    id: 'ret-8',
    category: 'retention',
    title: 'Be honest with ratings',
    body: 'Tap Again whenever you hesitated badly — seeing a card sooner keeps long-term review painless.',
  },

  // Gentle recovery after misses
  {
    id: 'rec-1',
    category: 'recovery',
    title: 'Misses are useful',
    body: 'Missing a card now highlights exactly what to reinforce — much better than finding out on test day.',
  },
  {
    id: 'rec-2',
    category: 'recovery',
    title: 'Reset and breathe',
    body: 'No stress on that one. Read the answer slowly, tie it to one keyword, and move on.',
  },
  {
    id: 'rec-3',
    category: 'recovery',
    title: 'Tighten the wording',
    body: 'If the same card trips you up repeatedly, edit the prompt so it asks one crisp question.',
  },

  // Break reminders
  {
    id: 'brk-1',
    category: 'break',
    title: 'Time for a short break',
    body: 'Step away for a few minutes to let your brain consolidate what you just studied.',
  },
  {
    id: 'brk-2',
    category: 'break',
    title: 'Pause for sharper focus',
    body: 'A 5-minute rest restores attention better than pushing through tired eyes.',
  },

  // Eye rest (20-20-20)
  {
    id: 'eye-1',
    category: 'eye',
    title: '20-20-20 eye rest',
    body: 'Look at something about 20 feet away for 20 seconds and let your eyes blink naturally.',
  },
  {
    id: 'eye-2',
    category: 'eye',
    title: 'Soften your gaze',
    body: 'Quick reset: look away from the screen across the room for a slow count of ten.',
  },

  // Hydration & posture
  {
    id: 'hyd-1',
    category: 'hydration',
    title: 'Water check',
    body: 'Take a quick sip of water — even mild dehydration drags down focus and working memory.',
  },
  {
    id: 'pos-1',
    category: 'posture',
    title: 'Quick posture reset',
    body: 'Drop your shoulders, unclench your jaw, and straighten your spine for a breath.',
  },
];

export function pickBuddyMessage(
  categories: BuddyTipCategory[],
  excludeId?: string
): BuddyMessage {
  const pool = BUDDY_MESSAGES.filter(
    (m) => categories.includes(m.category) && m.id !== excludeId
  );
  const fallback = pool.length > 0 ? pool : BUDDY_MESSAGES;
  return fallback[Math.floor(Math.random() * fallback.length)];
}

export function buildMilestoneMessage(count: number): BuddyMessage {
  if (count === 1) {
    return {
      id: `ms-${count}`,
      category: 'milestone',
      title: 'First card done',
      body: 'Nice start! The first review always breaks the inertia.',
    };
  }
  if (count === 5) {
    return {
      id: `ms-${count}`,
      category: 'milestone',
      title: '5 cards reviewed',
      body: 'Solid warmup. You’re in a good rhythm now.',
    };
  }
  if (count === 10) {
    return {
      id: `ms-${count}`,
      category: 'milestone',
      title: '10 cards reviewed',
      body: 'Double digits! Consider a quick sip of water if you need one.',
    };
  }
  if (count === 25) {
    return {
      id: `ms-${count}`,
      category: 'milestone',
      title: '25 cards reviewed',
      body: 'Serious focus today. Take a brief stretch soon to stay sharp.',
    };
  }
  return {
    id: `ms-${count}`,
    category: 'milestone',
    title: `${count} cards reviewed`,
    body: 'Impressive consistency. Your future self is going to thank you.',
  };
}
