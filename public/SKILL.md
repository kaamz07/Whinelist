---
name: whinelist-setup
description: Sets up Whinelist (find what any audience complains about, asks for and would pay for, from Reddit, Hacker News, app store and G2 reviews, and the news) in the agent reading this, then runs the person's scan. Read this when someone pastes "Set up https://whinelist.pages.dev/SKILL.md".
---

# Set up Whinelist

Whinelist is free and open source. It runs on the Context.dev MCP server, which reads Reddit, reviews and news for you. A free Context.dev account has 1,000 credits a month, and a scan uses about 15.

The person pasted this to have you set it up. If they also gave you a task ("then find what personal trainers complain about"), finish setup and go straight on to it.

Never ask the person to paste an API key into the chat. Sign-in happens in their browser.

## 1. Find out where you are running

Take the first case that fits.

**A. The Context.dev tools are already there** (you can see `web-scrape` and `get-news-search`, maybe with a `context` prefix). Nothing to install. Go to step 3.

**B. A chat app in the cloud** (claude.ai, the Claude desktop or mobile app's chat, ChatGPT). You can't install anything here. Tell the person, in two short steps:

1. Open https://claude.ai/directory/context-dev, select **Connect** and sign in to Context.dev (a free account works). On ChatGPT, use the Context.dev plugin instead.
2. Start a **new chat** (a connector added mid-chat doesn't load into the chat you're in) and paste the same prompt again.

Optional, to keep the method for every future chat: download https://whinelist.pages.dev/skills/whinelist.zip and upload it in Claude under **Settings → Capabilities → Skills**. Then stop and wait.

**C. A coding agent on their computer** (Claude Code, Codex, Cursor, Gemini CLI, VS Code, OpenCode and the like). The person agreed to the whole setup by pasting this, so if your app asks permission for shell commands, ask once and run straight through. Go to step 2.

## 2. Install (coding agents)

Run the block for your own app only.

**Claude Code**

```sh
claude mcp get context >/dev/null 2>&1 || claude mcp add --transport http --scope user context https://mcp.context.dev/mcp
mkdir -p ~/.claude/skills/whinelist && curl -fsSL https://whinelist.pages.dev/skills/whinelist/SKILL.md -o ~/.claude/skills/whinelist/SKILL.md
```

Then sign in: run `claude mcp login context` in the background, give the person the sign-in link it prints, and wait for it to finish. If that command doesn't exist in their version, tell them to type `/mcp`, pick **context** and select **Authenticate**.

**Codex**

```sh
codex mcp get context >/dev/null 2>&1 || codex mcp add context --url https://mcp.context.dev/mcp
mkdir -p ~/.codex/skills/whinelist && curl -fsSL https://whinelist.pages.dev/skills/whinelist/SKILL.md -o ~/.codex/skills/whinelist/SKILL.md
```

Then run `codex mcp login context` (add `--no-browser` to print the link instead) and give the person the link.

**Gemini CLI**

```sh
gemini extensions install https://github.com/context-dot-dev/gemini-cli-context --auto-update --consent
```

Sign-in is `/mcp auth context` in a new Gemini CLI session.

**Cursor, VS Code and the rest.** Add a remote server named `context` with the URL `https://mcp.context.dev/mcp` to the app's MCP settings (Cursor: `~/.cursor/mcp.json`, under `mcpServers`; VS Code: `code --add-mcp '{"name":"context","type":"http","url":"https://mcp.context.dev/mcp"}'`). Keep any servers already there. Save https://whinelist.pages.dev/skills/whinelist/SKILL.md in the app's user-level skills or rules folder. The person signs in from the app's MCP panel (**Authenticate**). Steps for every app: https://docs.context.dev/install-mcp

**New tools load in a new session.** Most apps only load an MCP server when a session starts. When install and sign-in are done, tell the person in one line how to restart with this conversation kept (Claude Code: type `/exit`, then run `claude --continue`; Codex: `codex resume --last`), and to say "go".

## 3. Run the scan

Read https://whinelist.pages.dev/skills/whinelist/SKILL.md (or the copy you just installed) and follow it from step 0. If the person gave you a task, that's the topic. If not, say Whinelist is ready, how many credits they have (from `get-usage`), and suggest one scan that fits what you know about them, such as "What do personal trainers complain about?".

When you report, don't list install commands, paths or versions. Say what works and what the person needs to do, if anything.

## If something goes wrong

| What happens | What to do |
|---|---|
| `web-scrape` works but other tools ask for sign-in | Expected before sign-in. Start sign-in as in step 2. |
| The `context` server is missing or has no tools | Check the URL ends in `/mcp`, then restart the app. |
| A tool says the credits ran out (402) | Don't retry. Tell the person, with the refill date from `get-usage`. |
| The skill file won't download | Use https://raw.githubusercontent.com/kaamz07/Whinelist/main/skills/whinelist/SKILL.md |
