# Whinelist

![Whinelist: find the problems people will pay to solve](docs/cover.png)

**Try it: [whinelist.pages.dev](https://whinelist.pages.dev)** · 2 free scans a day, no sign-up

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
| News | Context.dev news search, last 90 days | 1 credit |
| App Store, Google Play, G2 | Context.dev's review parsers: 500 App Store, 200 Google Play and 25 G2 (1–3 star) reviews | 1 credit per app |

You don't have to name the products. After reading the posts, Claude Haiku picks the 2 products the audience talks about most and names their maker (`src/pick.js`). Whinelist then finds their listings (`src/sources/products.js`):

- **App Store:** Apple's free search API. The developer must be the maker, so another company's app with the same name is left out.
- **Google Play and G2:** one Context web search each. The Google Play package must belong to the same developer as the App Store app.

### What a scan costs

| Step | Credits |
|---|---|
| Find the communities, read 3 of them, search Reddit twice | about 6 |
| News | 1 |
| Find the 2 products' Google Play and G2 listings | up to 4 |
| Read their App Store, Google Play and G2 reviews | up to 6 |
| Hacker News, App Store search, the product pick and the written answer | free |
| **Total** | **about 15** |

A free [Context.dev](https://www.context.dev/signup) account has 1,000 credits a month: **about 65 scans**. Each report shows what it cost on its Sources tab. Name the products yourself (`--g2`, `--appstore`, `--play`) to skip the lookup.

## Run it

Needs Node 20 or newer, no installs.

```bash
git clone https://github.com/kaamz07/Whinelist && cd Whinelist
cp .dev.vars.example .dev.vars   # then paste your Context.dev key
node bin/whinelist.js "shopify merchants"
```

Add competitors' reviews:

```bash
node bin/whinelist.js "shopify merchants" --g2 shopify --appstore 371294472 --play com.shopify.mobile
```

Other options: `--sub <name>` to pick communities yourself, `--window week|month|year`, `--communities 3`, `--no-hn`, `--no-news`. It writes `reports/<topic>.md` and `reports/<topic>.json`.

## Use it in Claude

The Whinelist skill teaches Claude the same method, using the Context.dev connector. There is no code to run, and scans use your own free Context.dev credits.

### Claude Code: copy and paste this

Paste this into Claude Code. It installs everything:

```text
Set up Whinelist for me:
1. Add the Context.dev MCP server for my user by running:
   claude mcp add --transport http --scope user context https://mcp.context.dev/mcp
   (If it already exists, skip this step.)
2. Install the Whinelist skill by running:
   mkdir -p ~/.claude/skills/whinelist && curl -fsSL https://raw.githubusercontent.com/kaamz07/Whinelist/main/skills/whinelist/SKILL.md -o ~/.claude/skills/whinelist/SKILL.md
3. Tell me what you installed. Then tell me to type /mcp, choose "context", sign in to Context.dev in the browser (a free account works), and start a new session.
```

Then ask: *"What do freelance designers complain about?"*

### Claude on the web or desktop

1. Open the [Context.dev connector](https://claude.ai/directory/context-dev), select **Connect**, and sign in to Context.dev.
2. Download [whinelist.zip](https://github.com/kaamz07/Whinelist/raw/main/skills/whinelist.zip), then upload it in Claude's settings under **Skills**.
3. Start a new chat, check that Context.dev is on under **+ → Connectors**, and ask: *"What do freelance designers complain about?"*

## Rules it follows

- Public posts and reviews only, each linked to the original. It never republishes whole posts.
- It keeps no usernames and never contacts or replies to anyone.

## Status

Live at https://whinelist.pages.dev: 2 free scans a day, then Sign in with Context to run scans on your own free credits. Reports have share links and export to Markdown or CSV.

Also working: the command line and the Claude skill.
Next: saved audiences and daily keyword alerts.

---

Context.dev provides my API credits through its ambassador program. MIT licence.
