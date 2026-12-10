---
name: whinelist
description: Find what a group of people complain about, ask for and would pay for, across Reddit, Hacker News, App Store, Google Play and G2 reviews, and the news, sorted into six themes (solution requests, pain and anger, ideas, money talk, opportunities, advice requests) with quotes and links, using the Context.dev MCP tools (web-scrape with Context's Reddit and review parsers, get-news-search, create-monitor). Use whenever someone wants to validate a startup or product idea, find problems worth solving, do customer or market research on Reddit, find the subreddits where an audience talks, read what users say about a competitor, or asks for a GummySearch alternative, even if they don't mention Context.
---

# Whinelist

Turn a topic ("Shopify merchants", "freelance designers", "people who use Notion") into a short report of real problems: where those people talk, what they complain about, what they ask for, and what they say they'd pay for. Every finding is a quote with a link to the original post or review.

The tools fetch. This skill is the method around them: where to look, how to sort what comes back into GummySearch's six themes, and how to report it honestly. Follow the steps in order.

## 0. Before you start

- **Check the tools.** You need the Context.dev MCP tools `web-scrape`, `web-search` and `get-news-search` (and `create-monitor` for the optional alert). If they're missing, follow https://whinelist.pages.dev/SKILL.md to set them up, then come back here.
- **Check the balance.** Call `get-usage` and say how many credits they have. A scan costs about **15 credits**: about 8 for Reddit and news, and about 7 to find and read the reviews of 2 products. A free account gets 1,000 credits a month.
- **Get the topic.** If it's vague ("startups"), ask once who exactly: a role, a hobby, a customer of a product. Ask whether there are competitor products to include (their G2 page, App Store or Google Play link).

## 1. Find where they talk (1 credit)

Call `web-scrape` with Context's Reddit search parser, looking for communities:

```json
{ "url": "https://www.reddit.com/search/?q=<topic>&type=sr",
  "formats": { "parse": true },
  "parseParams": { "type": "prebuilt", "parser": "reddit-search", "limit": 25 } }
```

Drop NSFW, quarantined and private communities. Show the top 5–10 as a table: name, members, one-line description. Pick the **3 most on-topic** (not just the biggest) to read, and say which and why.

## 2. Read the conversations (about 5 credits, run in parallel)

For each of the 3 communities, the top posts of the last month (1 credit each, 100 posts):

```json
{ "url": "https://www.reddit.com/r/<name>/top/?t=month",
  "formats": { "parse": true },
  "parseParams": { "type": "prebuilt", "parser": "reddit-subreddit", "limit": 100 } }
```

Questions and complaints rarely reach the top, so also search for them inside those communities (1 credit), and across all of Reddit (1 credit). Reddit's search accepts `subreddit:` and `OR`:

```
https://www.reddit.com/search/?q=(subreddit:<a> OR subreddit:<b> OR subreddit:<c>) ("looking for" OR "is there" OR alternative OR recommend OR "would pay" OR "I wish" OR frustrated)&type=link&sort=relevance&t=year
https://www.reddit.com/search/?q=<topic> ("looking for" OR "is there" OR alternative OR "would pay" OR "I wish" OR frustrated)&type=link&sort=relevance&t=year
```

Both use the `reddit-search` parser with `"limit": 100`. URL-encode the query.

**Hacker News** is free and needs no Context call. If you can fetch URLs, read `https://hn.algolia.com/api/v1/search?query=<topic>&tags=(story,comment)&hitsPerPage=100`. Otherwise skip it and say so.

**News** (1 credit): `get-news-search` with the natural-language query `<topic> problems complaints`, the last 90 days, 10 results. Skip press releases.

## 3. Read the reviews (about 7 credits)

**Pick 2 products.** Use the ones the person named. If they named none, pick them from the posts you read: the 2 platforms or apps this audience runs its work on (the marketplace they sell on, the software they use daily), not tools mentioned once in passing. If the audience is in a country or city, pick what is used there ("Bayut" and "Property Finder" for Dubai agents). Say which you picked and why.

**Find their listings.** App Store: Apple's free search API, no credit (`https://itunes.apple.com/search?term=<name>&entity=software&country=<cc>&limit=10`), where `<cc>` is the audience's country (`ae` for Dubai, `us` if none). Keep the app whose `sellerName` or `sellerUrl` is the product's own maker, not a look-alike. Google Play and G2: `web-search` for `<name> app` on `play.google.com` and `<name> reviews` on `g2.com` (1 credit each). Skip any listing you can't match to the right maker.

**Read the reviews**, 1 credit each, in the audience's country store:

| Source | `parser` | URL |
|---|---|---|
| G2 (25 newest, 1–3 stars) | `g2-reviews` | `https://www.g2.com/products/<slug>/reviews?filters%5Bnps_score%5D%5B%5D=1&filters%5Bnps_score%5D%5B%5D=2&filters%5Bnps_score%5D%5B%5D=3` |
| App Store (500 newest) | `app-store-reviews` | `https://apps.apple.com/<cc>/app/id<number>` |
| Google Play (200 newest) | `google-play-reviews` | `https://play.google.com/store/apps/details?id=<package>&hl=en&gl=<cc>` |

On G2, the `dislikes` field holds the pain. In app reviews, 1–2 stars are pain by default.

## 4. Sort into the six themes

Read every post title and body, and every review. Put each one in any themes it fits, keeping the **one sentence** that shows it:

| Theme | What counts | Examples |
|---|---|---|
| **Solution requests** | Asking for a tool, app or fix | "Is there an app that…", "alternative to X", "which tool do you use for…?" |
| **Pain and anger** | Frustration, complaints | "sick of", "nightmare", "support is useless", 1–2 star reviews |
| **Ideas** | Wishes and suggestions | "I wish there was…", "would be great if…", "someone should build…" |
| **Money talk** | Prices, spending, willingness to pay | "I'd pay $20/month", "my app bill is $45 a month", "they raised prices" |
| **Opportunities** | Gaps and manual work | "there's no easy way to…", "I do this manually", "missing a basic feature" |
| **Advice requests** | Asking what to do | "any advice?", "should I…?", "how do you…?" |

Be strict. Store revenue ("doing $5k a month") is not money talk unless it's about spending or prices. A post that merely mentions "an app" is not a solution request. Skip off-topic posts.

## 5. Report

Write the report in this order, plain and short:

1. **One line:** how many posts and reviews you read, from which sources, and what it cost in credits.
2. **Where they talk:** the communities table.
3. **The 3–5 biggest problems.** Group the themed posts into problems, then rank by how often they come up and how much engagement they get (upvotes, comments, low ratings). For each problem: one sentence naming it, how many posts mention it, 2–3 short quotes, each with a link, and the sources it appears in. A problem that shows up in several sources (say Reddit and app reviews) is stronger than one seen in a single place. Say so.
4. **The six themes:** a table of counts, then the 3–5 best quotes for each non-empty theme, each linked.
5. **Hot discussions:** the 5 most-discussed threads.
6. **What this doesn't show:** be honest about gaps (a quiet niche, few posts, only one source).

Quote short sentences only, and link every one. Never show usernames. Never invent a quote, a count or a link. If a source failed or returned nothing, say so.

## 6. Optional: track it

If they want to hear about new posts, set up a daily keyword alert with `create-monitor`, as a search monitor on the community search URL from step 2, sorted by `new` with `t=day`. A search monitor costs 2 credits per run, so daily is about 60 credits a month. Ask before creating it and tell them the cost.

## Rules

- Public posts and reviews only, each linked to the original. Don't republish whole posts.
- Don't reply to, message or contact anyone on their behalf, and don't draft spammy promotional replies.
- Don't collect usernames or build lists of people.
