# Whinelist

**Find out what people complain about, ask for and would pay for. Free and open source, a GummySearch replacement that looks beyond Reddit.**

Type a topic, like "Shopify merchants" or "freelance designers". Whinelist finds the communities where those people talk, reads what they post and what they write in app and software reviews, and sorts it into six themes, each with real quotes and links:

| Theme | What it catches |
|---|---|
| Solution requests | "Is there an app that…", "alternative to X" |
| Pain and anger | Frustration, complaints, 1–2 star reviews |
| Ideas | "I wish there was…", "someone should build…" |
| Money talk | "I'd pay $20/month", "they raised prices again" |
| Opportunities | "There's no easy way to…", "I do it manually" |
| Advice requests | "Should I…?", "any advice?" |

On the website, each report starts with an answer: the audience's top problems ranked, what to build for each, the products they complain about and what they spend. Claude Haiku 5.5 writes it from the matched posts (about $0.003 a report), and every point links to the posts it comes from (`src/answer.js`).

## Sources

| Source | How | Cost |
|---|---|---|
| Reddit | Context.dev's Reddit parsers: community search, top posts, in-community search | 1 credit per 100 posts |
| Hacker News | Official free search API | Free |
| App Store, Google Play | Context.dev's review parsers (500 and 200 newest reviews) | 1 credit per app |
| G2 | Context.dev's G2 parser (25 newest 1–3 star reviews) | 1 credit per product |
| News | Context.dev news search, last 90 days | 1 credit |

A scan costs about **8 credits**, plus 1 per product. A free [Context.dev](https://www.context.dev/signup) account has 1,000 credits a month, so about 100 scans.

## Run it

Needs Node 20 or newer, no installs.

```bash
git clone https://github.com/kaamz07/whinelist && cd whinelist
cp .dev.vars.example .dev.vars   # then paste your Context.dev key
node bin/whinelist.js "shopify merchants"
```

Add competitors' reviews:

```bash
node bin/whinelist.js "shopify merchants" --g2 shopify --appstore 371294472 --play com.shopify.mobile
```

Other options: `--sub <name>` to pick communities yourself, `--window week|month|year`, `--communities 3`, `--no-hn`, `--no-news`. It writes `reports/<topic>.md` and `reports/<topic>.json`.

## Use it in Claude

`skills/whinelist` is a skill that teaches Claude the same method with the Context.dev connector, with no code to run.

1. Connect Context.dev: in Claude Code, `claude mcp add --transport http context https://mcp.context.dev/mcp`; in Claude on the web or desktop, add the [Context.dev connector](https://docs.context.dev/integrations/claude-connector).
2. Copy `skills/whinelist` to `~/.claude/skills/`, or zip it and upload it in Claude's Skills settings.
3. Ask: "What do freelance designers complain about?" or "Find problems worth solving for Shopify merchants".

## Rules it follows

- Public posts and reviews only, each linked to the original. It never republishes whole posts.
- It keeps no usernames and never contacts or replies to anyone.

## Status

Live at https://whinelist.pages.dev: 2 free scans a day, then Sign in with Context to run scans on your own free credits. Reports have share links and export to Markdown or CSV.

Also working: the command line and the Claude skill.
Next: saved audiences and daily keyword alerts.

---

Context.dev provides my API credits through its ambassador program. MIT licence.
