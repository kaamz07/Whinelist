// Turns the matched posts into an answer: the problems ranked, what to build, the tools people want
// to leave, and what they spend. Claude Haiku only sorts and words things. Every claim points back to
// numbered posts, and the page shows those posts as proof, so nothing is stated without a source.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

export const ANSWER_MODEL = 'claude-haiku-5-5';

const posts = z.array(z.number().int());
const AnswerSchema = z.object({
  summary: z.string(),
  problems: z.array(z.object({ title: z.string(), who: z.string().nullable(), detail: z.string(), build: z.string(), evidence: posts })),
  tools: z.array(z.object({ name: z.string(), note: z.string(), evidence: posts })),
  spend: z.string().nullable(),
});

// How many posts from each theme the model reads (about 10k tokens in all).
const TAKE = { solution_requests: 30, pain_anger: 30, money_talk: 20, ideas: 10, opportunities: 10, advice_requests: 20 };

const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

export function evidenceList(report) {
  const seen = new Set();
  const list = [];
  for (const t of report.themes) {
    for (const it of t.items.slice(0, TAKE[t.id] ?? 10)) {
      // Reviews of one app share a link (its reviews page), so a post is the link plus its text.
      const key = it.url + '|' + (it.quote || it.title || '');
      if (!it.url || seen.has(key)) continue;
      seen.add(key);
      list.push({ ...it, theme: t.id });
    }
  }
  return list;
}

function promptFor(topic, list) {
  const lines = list.map((it, i) => {
    const stats = [it.score ? it.score + ' points' : '', it.comments ? it.comments + ' comments' : '', it.rating != null ? it.rating + ' stars' : ''].filter(Boolean).join(', ');
    return `[${i}] ${it.theme} | ${it.where}${stats ? ' | ' + stats : ''}\n    "${clip(it.quote || it.title, 240)}"${it.title && it.title !== it.quote ? `\n    post: ${clip(it.title, 120)}` : ''}`;
  });
  return `Audience: ${topic}

Below are ${list.length} numbered posts, comments and reviews written by or about this audience, each tagged with the theme it matched.

${lines.join('\n')}

Write the answer a founder needs: which problems this audience has that they would pay to solve.

Fill in these fields:
{
  "summary": "2 or 3 plain sentences: the biggest problems and where the money is. No hype.",
  "problems": [
    {
      "title": "the problem in 4 to 9 plain words, from the audience's side",
      "who": null when it is the audience's own problem, or the other group (for example "patients") when the posts are by their customers,
      "detail": "1 or 2 sentences on why it hurts, using what the posts say",
      "build": "1 sentence: a product or service that would solve it",
      "evidence": [post numbers that show this problem, best first]
    }
  ],
  "tools": [
    { "name": "a named product, app, service or company", "note": "what they say about it, in under 12 words", "evidence": [post numbers] }
  ],
  "spend": "1 sentence on what they pay or say they would pay, with the numbers the posts give, or null if no post says"
}

Rules:
- 4 to 7 problems, ranked: most posts and the strongest feeling first. Group posts that describe the same problem.
- Only problems this audience has in their work or life. Skip posts that are off topic, jokes, or people selling something.
- Every problem needs at least 2 post numbers. Every tool needs at least 1. Use only numbers from the list.
- Communities often mix the audience with their customers (patients in a dentists forum, guests in a hosts forum). Put the audience's own problems first. Customer problems can stay, but name that group in "who".
- Tools: up to 8 named products, apps, services or companies people complain about, want to replace or ask alternatives for. Not everyday objects or generic categories.
- Write for someone with no context. Short sentences. No marketing words.
- Post numbers go only in the evidence lists, never in the text.`;
}

const slimEvidence = (it) => ({ source: it.source, url: it.url, title: it.title, where: it.where, date: it.date, score: it.score, comments: it.comments, rating: it.rating, quote: it.quote });

export function shape(raw, list) {
  if (!raw || !Array.isArray(raw.problems)) return null;
  const pick = (ids) => [...new Set((Array.isArray(ids) ? ids : []).map(Number))].filter((i) => Number.isInteger(i) && list[i]).map((i) => slimEvidence(list[i]));
  // Strip any post numbers the model left in the text, like "(57)" or "(posts 3, 8)".
  const str = (s, n) => (typeof s === 'string' && s.trim() ? clip(s.replace(/\s*\((?:posts?\s*)?\d+(?:\s*,\s*\d+)*\)/gi, '').trim(), n) : null);
  const problems = raw.problems
    .map((p) => ({ title: str(p.title, 90)?.replace(/^\w/, (c) => c.toUpperCase()), who: str(p.who, 40), detail: str(p.detail, 320), build: str(p.build, 220), evidence: pick(p.evidence) }))
    .filter((p) => p.title && p.evidence.length >= 2)
    .slice(0, 7);
  if (!problems.length) return null;
  const tools = (Array.isArray(raw.tools) ? raw.tools : [])
    .map((t) => ({ name: str(t.name, 40), note: str(t.note, 120), evidence: pick(t.evidence) }))
    .filter((t) => t.name && t.evidence.length)
    .slice(0, 8);
  return { summary: str(raw.summary, 600), problems, tools, spend: str(raw.spend, 300), model: ANSWER_MODEL };
}

// About 12k tokens in and 2-4k out: roughly $0.003 an answer on Haiku 5.5.
export async function writeAnswer(apiKey, report) {
  if (!apiKey) return null;
  const list = evidenceList(report);
  if (list.length < 6) return null;
  const client = new Anthropic({ apiKey, maxRetries: 2 });
  const response = await client.messages.parse({
    model: ANSWER_MODEL,
    max_tokens: 16000,
    output_config: { effort: 'medium', format: zodOutputFormat(AnswerSchema) },
    system: 'You are a careful market researcher. You only state what the numbered posts support.',
    messages: [{ role: 'user', content: promptFor(report.topic, list) }],
  });
  if (response.stop_reason === 'refusal' || !response.parsed_output) return null;
  return shape(response.parsed_output, list);
}
