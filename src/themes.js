// GummySearch's six customer-discovery themes, matched with plain phrase patterns.
// Free and instant: no AI call. A post can match several themes.
// Each theme keeps the sentence that matched, so the report can quote it.

export const THEMES = [
  {
    id: 'solution_requests',
    label: 'Solution requests',
    hint: 'People asking for a tool or a fix',
    // Makers announcing their own product ("I built a free alternative to…") are not requests.
    not: /\b(?:i|we)(?:'ve| have)? (?:just )?(?:built|made|launched|created|released)\b|\bshow hn\b|\bi'?m (?:building|making|offering)\b|\bbuilding an? \w+ alternative\b/i,
    patterns: [
      /\bis there (?:a|an|any) (?:tool|app|software|service|platform|plugin|extension|website|way)\b/i,
      /\b(?:looking for|searching for|(?:i|we) need|recommend me) (?:a|an) (?:good |simple |better |cheap |free )?(?:tool|app|software|service|platform|plugin|solution|alternative|crm|integration)\b/i,
      { re: /\b(?:any|what|which) (?:good |decent )?(?:tools?|apps?|software|services?|platforms?) (?:that|for|to|do you|would you|you'?d)\b/i, question: true },
      { re: /\balternatives? (?:to|for)\b/i, question: true },
      /\b(?:looking for|need|want|any|best|good|cheaper|free) (?:an? )?alternatives?\b/i,
      /\b(?:does anyone|anyone) know (?:of )?(?:a|an|any) (?:tool|app|service|way)\b/i,
      /\brecommend(?:ations?)? (?:for )?(?:a|an|any) (?:tool|app|software|service|platform)\b/i,
    ],
  },
  {
    id: 'pain_anger',
    label: 'Pain and anger',
    hint: 'Frustrations and complaints',
    patterns: [
      /\b(?:frustrat\w*|infuriat\w*|furious|angry|pissed)\b/i,
      /\b(?:i hate|we hate|hate (?:it|that|how|when)|sick of|tired of|fed up|can'?t stand|driving me (?:crazy|nuts|insane))\b/i,
      /\b(?:is|are|was|keeps?|still|completely|totally) broken\b/i,
      /\b(?:nightmare|useless|unusable|rip-?off|ripped off|scam(?:my)?|garbage|waste of (?:time|money))\b/i,
      /\b(?:worst|terrible|awful|horrible) (?:\w+ )?(?:experience|support|app|platform|service|update|ever)\b/i,
      /\b(?:struggling|struggle) (?:with|to)\b/i,
    ],
  },
  {
    id: 'ideas',
    label: 'Ideas',
    hint: 'Wishes and suggestions for something new',
    patterns: [
      /\bi wish (?:there (?:was|were)|someone would|it (?:had|could|would)|they (?:would|had))\b/i,
      /\bwould be (?:great|nice|amazing|awesome|cool|helpful) (?:if|to have)\b/i,
      /\bsomeone (?:should|needs to) (?:build|make|create)\b/i,
      /\bfeature request\b/i,
      /\bwhy (?:doesn'?t|isn'?t|can'?t|won'?t) (?:there|it|anyone|they)\b/i,
    ],
  },
  {
    id: 'money_talk',
    label: 'Money talk',
    hint: 'Spending, prices and willingness to pay',
    patterns: [
      /\b(?:would (?:happily |gladly )?pay|willing to pay|i'?d pay|happy to pay|shut up and take my money)\b/i,
      { re: /\$\s?\d[\d,.]*\s?(?:k\b)?\s?(?:\/|a |per )\s?(?:mo|month|yr|year|user|seat)\b/i, also: /\b(?:pay|paying|paid|price|pricing|cost|costs|bill|billed|charge[sd]?|subscription|plan|fees?|spend|spent|spending)\b/i },
      /\b(?:spent|spending|spend|paying|paid|charged|cost(?:s|ing)? (?:me|us)) (?:over |about |around |nearly )?\$\s?\d/i,
      /\b(?:too expensive|overpriced|price (?:increase|hike)|raised (?:their|the) prices?|hidden fees?|charged (?:me|us) twice)\b/i,
      /\b(?:budget (?:of|is)|worth the money|not worth (?:it|the money|paying))\b/i,
    ],
  },
  {
    id: 'opportunities',
    label: 'Opportunities',
    hint: 'Gaps: things that could be done better',
    patterns: [
      /\b(?:there'?s|there is) no (?:good |easy |simple |decent )?(?:way|tool|app|option) to\b/i,
      /\bno (?:good|easy|simple|decent) way to\b/i,
      /\b(?:missing|lacks?|lacking) (?:a |the )?(?:feature|way|option|basic)\b/i,
      /\b(?:could|should) be (?:so much )?(?:better|easier|simpler|automated)\b/i,
      /\b(?:nobody|no one) (?:has )?(?:built|makes|offers|solved)\b/i,
      /\b(?:do|doing) (?:it|this|everything) manually\b/i,
    ],
  },
  {
    id: 'advice_requests',
    label: 'Advice requests',
    hint: 'People asking what to do',
    patterns: [
      /\bany (?:advice|tips|suggestions|recommendations)\b/i,
      /\bhow (?:do|should|can|would) (?:i|we|you)\b/i,
      /\bwhat (?:would|should) (?:you|i) do\b/i,
      /\b(?:need|want) (?:some )?(?:help|advice)\b/i,
      /\bshould i\b/i,
      /\bwhat'?s the best way to\b/i,
    ],
  },
];

const SENTENCE = /[^.!?\n]+[.!?]?/g;

// One combined pattern per theme, to skip texts that can't match without splitting them into sentences.
const QUICK = new Map(THEMES.map((t) => [t.id, new RegExp(t.patterns.map((p) => (p instanceof RegExp ? p : p.re).source).join('|'), 'i')]));

/** Returns the themes a text matches, each with the first sentence that matched (at most 240 characters). */
export function classify(text) {
  if (!text) return [];
  const out = [];
  let sentences = null;
  for (const theme of THEMES) {
    if (!QUICK.get(theme.id).test(text)) continue;
    if (theme.not?.test(text)) continue;
    sentences ??= text.match(SENTENCE) || [text];
    for (const s of sentences) {
      if (theme.patterns.some((p) => matches(p, s))) {
        out.push({ id: theme.id, quote: clip(s.trim().replace(/\*\*|__/g, '').replace(/^[*>#•\-\s]+/, ''), 240) });
        break;
      }
    }
  }
  return out;
}

// A pattern is a RegExp, or { re, question: true } (only in a sentence with "?"),
// or { re, also: RegExp } (only when the sentence also matches `also`).
function matches(p, s) {
  if (p instanceof RegExp) return p.test(s);
  if (!p.re.test(s)) return false;
  if (p.question && !s.includes('?')) return false;
  if (p.also && !p.also.test(s)) return false;
  return true;
}

export function clip(s, n) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}
