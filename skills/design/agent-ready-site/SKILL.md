---
name: agent-ready-site
description: "Make any of the user's websites readable and usable by AI agents (ChatGPT, Claude, Perplexity, browser agents) and pass Cloudflare's \"Is your site agent-ready?\" scan (isitagentready.com), the way homevloot.app went from 25 to level 4 on 10 Dec 2026. Use whenever the user pastes a scan result or one of its items (Markdown negotiation, Content Signals, Link headers, DNS-AID, API catalog, MCP card, WebMCP, Agent Skills, ARD ai-catalog, Poppy, OAuth discovery, llms.txt), asks to make a site \"agent ready\", \"AI ready\", \"readable for ChatGPT\", \"found by AI search\", or wants another site to get the same treatment, even if he doesn't name the scan."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Agent-ready site

Goal: an AI that a buyer asks about us can read the site, find the right page, quote the real prices and send
the person to the one action. The scan score follows from that; it is the meter, not the goal.

Worked example, all of it live: HomeFleet repo, `srv/site/lib/agent-md.ts` (+ `agent-md.test.ts`),
`srv/site/app/{md,robots.txt,openapi.json,.well-known/*}`, `srv/site/app/agent-tools.tsx`,
`srv/site/next.config.ts`, `srv/site/open-next.config.ts`, log `home/kb/raw/2026-12-10-agent-ready-and-gsc-intent-filter.md`.
Read those before building on a Next.js site: copying their shape is faster than reinventing it.

## The one rule: declare only what is real

Every file in this skill tells an agent "this exists here". A stub that points at nothing (an OAuth server we
don't run, an MCP card for a server we don't have) makes agents fail on our domain and is a lie to them. So:
build the items the site can back, skip the rest, and say plainly which you skipped and why. Al asked for this
when we skipped OAuth and the MCP card; the score still reached level 4.

## Step 1: measure before touching anything (RAN, not READ)

```bash
bash ~/.claude/skills/agent-ready-site/scripts/verify.sh https://SITE   # every item below, plus the scanner's own verdict
QUERY=borg node ~/.claude/skills/agent-ready-site/scripts/webmcp-demo.mjs https://SITE   # item 9 in a real browser
```

verify.sh checks items 1-8 and 10-12 itself: the MCP card AND a live `initialize` + `tools/list` on its endpoint,
and markdown on every sitemap page (not only `/`). Scanner items this skill never builds (OAuth, auth.md, A2A, Web
Bot Auth, the agent-payment protocols) print as `skip (skipped on purpose: …)`, not as misses. Any site works:
nothing in the scripts names a brand (the board takes `BRAND=<name>`, the demo finds tools by what the page registers).

Also measure the site's health first: fetch every sitemap URL a few times, 8 at once. On homevloot.app a quarter
of pages returned Cloudflare error 1102 under light load, which matters more than any scan point (see Hosting).
Read the repo's `kb/output/` checklists too, then decide the list of items to build.

**Read the scanner's own instructions for each item before building it.** It publishes one skill per check:
`curl -s https://isitagentready.com/.well-known/agent-skills/index.json`, then each `.../<name>/SKILL.md`. Field
names come from there, not from memory: we wrote `id` and `host.domain` in the ARD catalog from guesswork, the
scan failed with "entry is missing identifier", and the scanner's ARD skill said `identifier` all along.

## Step 2: one source, one pure module, tests first

Put every agent text in one pure module made from the site's own content (pages, prices, product facts), so an
agent can never read a price or page the site doesn't show. Routes stay thin wrappers. Write the test first for
each item (it should fail), then the code. Homevloot's module: `lib/agent-md.ts`, 17 tests.

## Step 3: the items, in the order that pays

| # | Item (scan name) | What to serve | Gotchas we hit |
|---|---|---|---|
| 1 | robots.txt AI rules + Content Signals | `User-agent: *` group with `Content-Signal: search=yes, ai-input=yes, ai-train=yes` inside it, then each AI bot named with `Allow: /`, `Sitemap:` | Next's `robots.ts` cannot write Content-Signal: make `app/robots.txt/route.ts`. Signal goes INSIDE the `*` group. ai-train is a business call: default yes (we want AIs to know us), say so in one line. |
| 2 | Markdown negotiation | Each page as markdown when asked `Accept: text/markdown`; header `content-type: text/markdown`, `x-markdown-tokens`, `Vary: Accept` | Build from content, not HTML scraping. Next: a static `app/md/[[...path]]/route.ts` + a `beforeFiles` rewrite on the accept header. No proxy/middleware on OpenNext Cloudflare. Full links only (no `](/x)`). |
| 3 | llms.txt | Title, one-line summary, every page with a line | Generate from the page list so it never names a missing page. |
| 4 | Link headers (RFC 8288) | On `/`: markdown alternate, llms.txt, sitemap, skills index, `rel="api-catalog"`, `rel="ai-catalog"` | Add each rel only once its target is live. |
| 5 | Search for agents | `GET /.well-known/search?q=` → markdown starting `# Search results for:`, header `accept-query: q`; `agent:endpoint/method/instructions/documentation` meta tags in every head | **Security:** echo the query on one line, letters/digits only, max 80, or a crafted link writes text on your domain for an AI (security review caught this). |
| 6 | Agent Skills index | `/.well-known/agent-skills/index.json` + one `SKILL.md`: what we are, prices, how to start | `sha256` in the index must be of exactly the served bytes: compute it from the same function. |
| 7 | API catalog (RFC 9727) | `/.well-known/api-catalog`, `application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"`, listing only real APIs (the search counts) + `/openapi.json` | OpenAPI must match what the route really answers. |
| 8 | ARD ai-catalog | `/.well-known/ai-catalog.json`, CORS `*`, `specVersion`, `host: {displayName, identifier: "did:web:<domain>"}`, entries with `identifier: urn:air:<domain>:<ns>:<name>`, `displayName`, `type`, exactly one `url`, 2-5 `representativeQueries`; `Agentmap:` line in robots.txt | The field is `identifier`, not `id`. Only real resources. |
| 9 | WebMCP | Forms: `toolname`, `tooldescription`, `toolparamdescription` attributes. Every page: a client component that feature-detects `document/navigator.modelContext`, registers tools that do what a visitor can already do, unregisters with an AbortSignal, warns (never swallows) on a refused tool | Tools never send, buy or log in on their own. Chrome needs a test flag; demo without it: `scripts/webmcp-demo.mjs`. |
| 10 | Poppy (Personal Agent Protocol) | `/.well-known/poppy.json`: `protocol_version "0.1"`, organization name + domain, `web: {}` | No `auth` unless a real sign-in exists. Informational, no score. |
| 11 | DNS-AID | DNS `HTTPS` record `_index._agents.<domain>` → `1 <domain>. alpn="h3,h2" port=443`, and DNSSEC on | Find the registrar via RDAP first. Registrar = Cloudflare → "Enable DNSSEC" is one button, Cloudflare passes the DS itself; the registry can take hours. Elsewhere: add the DS at that registrar. In the minutes the DS lands, lookups can flicker: recheck before calling it broken. |

| 12 | MCP server + card | A small read-only MCP server at `/mcp` (JSON-RPC over Streamable HTTP, one JSON answer per POST, 202 for notifications, 405 for GET) with tools that search, give prices, read a page; card at `/.well-known/mcp/server-card.json` with `serverInfo`, `transport.endpoint`, `capabilities` | Homevloot: `lib/mcp.ts` + `app/mcp/route.ts`. Make the card honest by building the server, not the other way round. Refuse `http://` origins, cap the body. `npx @modelcontextprotocol/inspector` is refused by the permission check (outside package): test with plain JSON-RPC curls. |

**Skip unless real** (and tell Al why): OAuth/OIDC discovery, OAuth protected resource, auth.md (these three are
optional in the scan and don't count toward the score), A2A agent card (only with a real agent behind it), Web Bot Auth (that is for bots that sign requests, not for
sites), commerce (x402, UCP, ACP, MPP, AP2). A real
MCP server belongs to a product with logins, not a marketing site: name it as a separate build if it fits.

## Hosting: make it stand up first

- **Next.js on Cloudflare (OpenNext):** without an incremental cache every visit re-renders in the Worker
  (`x-nextjs-cache: MISS`) and hits Cloudflare's per-request limit (error 1102). Fix in `open-next.config.ts`:
  `incrementalCache: staticAssetsIncrementalCache, enableCacheInterception: true` for sites that never
  revalidate. Proof: `x-opennext-cache: HIT`.
- Test on the real runtime before Al deploys: `pnpm exec opennextjs-cloudflare build && pnpm exec
  opennextjs-cloudflare preview --port 8799`, curl every new path, then `trash .open-next` (19 MB, ignored).
- `.well-known` folders work in the Next app router; route folders named like files (`poppy.json/route.ts`) too.
- **Static site on Netlify** (worked example: `~/git/fastr-site`, commit f54b71e): one generator
  `tools/agent-files.mjs` reads the sitemap pages and writes `site/md/*.md`, llms.txt, robots.txt, the skill +
  index, ai-catalog.json, poppy.json; a test fails while they are stale. An edge function
  (`netlify/edge-functions/markdown.mjs`) answers `Accept: text/markdown` by fetching the page's `.md` (fetch, not
  a URL rewrite, so the type and headers are ours); the path rule lives in one shared module both use. Headers
  (Link, Vary, CORS, types) go in `netlify.toml`. `npx netlify-cli dev` quit silently for us: test the edge
  function in node with a stand-in fetch, check headers live after the merge. Live = Al merges into `main`.
- Other hosts: same files, served statically; markdown negotiation via the host's rewrite on the Accept header,
  or Cloudflare's zone toggle "Markdown for Agents" if the plan has it.

## Hand-offs to Al (stage, he only clicks)

Claude never deploys. Give one numbered list: `! <deploy command>` (exact, no trailing dot: Al once typed
`sbin/deploy-site.` and the shell found no file), and any dashboard step staged in his Chrome with the form
filled and the tab on the button (DNS record Save, Enable DNSSEC). After his "done", verify yourself with
`scripts/verify.sh` and the scanner API, and report RAN.

## The two 100-question AI tests (run after the build, then monthly)

The scan says the files exist; these two say whether AIs actually get it right and find us. Al asks for 100
questions each, not 30. Keep both sets in the site's repo (`<site>/ai-test/`) so every rerun is comparable.

**1. Answer test: does an AI answer right from our site?** Write 100 questions a buyer would ask, each with the
facts a right answer must hold (`must`: every group needs one match; `mustNot`: claims that are wrong), taken from
the site's own content. Mix: prices, product, law or domain, getting started, company, and about 12 "trick"
questions on what the product does NOT do (right answer: no). Format: `templates/answer-questions.example.json`.
Run 4 fresh Sonnet agents, 25 each, told to use only curl on the live site (llms.txt, `Accept: text/markdown`,
the search, the skill) and never local files; each writes `{"id": "answer"}`. Grade:
`QUESTIONS=<site>/ai-test/questions.json node scripts/ai-test-grade.mjs answers*.json` (score per category and
every miss). Read every miss: a site error (fix the page), a gap in the agent texts (add it to the home markdown
or skill), or the AI misreading (sharpen the sentence). Homevloot, 10 Dec 2026: 93/100; the misses found three
live borg errors, Vlootie unexplained, and the "not yet" list scattered (now one list built from the site's own
"nog niet" sentences).

**2. Visibility test: do we come up when people ask without our name?** 100 search questions without the brand:
about half buyer intent ("software voor huisvesting arbeidsmigranten"), half the subjects the site answers.
Format: `templates/visibility-queries.example.txt` (`n. query`). Run 3 Sonnet agents (~33 each) with the WebSearch
tool; each appends ONE JSON line to `visibility-log.jsonl` right after each search comes back
(`{"n","query","found","position","page","top3"}`; Homevloot's old log used `"homevloot"`, read with `BRAND=homevloot`), so Al's board only marks a question "asked" once
its answer is in. Put the logging rule in the FIRST brief: sent later, agents had already run and backfilled.
Board: `AI_TEST_DIR=<site>/ai-test node scripts/ai-visibility-board.mjs` (unasked / asked + result, writes
`visibility-board.md`). WebSearch is US-based: say the score is a lower bound for Dutch users. Homevloot baseline
10 Dec 2026: 0 of 100; no Dutch vendor in its niche ranked either, government owns the law questions. The levers:
listings on the comparison sites that do rank, pages titled exactly like the open buyer questions, mentions on the
sites that own the subject.

## The baseline file (one page, rerun monthly)

Write `<site>/ai-test/BASELINE-<date>.md` with one row per measure (worked example: HomeFleet
`home/site/ai-test/BASELINE-2026-12-10.md`):
- the scan level and what still fails; the answer-test score; the visibility score;
- **brand mentions**: one Sonnet agent runs ~10 WebSearch queries on the brand name (name alone, the domain in
  quotes, name + product word, name + maker, name + LinkedIn, name + the AI assistant's name, name + review) and
  counts external domains that really mention it, with type and whether they link; plus the places expected but
  missing (Capterra, GetApp, G2, KVK, LinkedIn page) and look-alike names that collide;
- **Search Console** (Al's Chrome, he is logged in; read only): Page indexing (indexed / not, with reasons),
  Performance 28 days (clicks, impressions, average position, top queries), Links (outside links; a new property
  says "Processing data"), Sitemaps (last read, pages found), and the buying-intent filter: Performance → Query →
  Custom (regex), also as a URL: `.../performance/search-analytics?resource_id=sc-domain%3A<domain>&num_of_days=90&query=~<url-encoded regex>`:
  `(?i)\b(vs|versus|vergelijken|vergelijking|alternatie(f|ven)|concurrent(en)?|prijs|prijzen|kosten|tarieven|reviews?|ervaringen|goedkoper|beste|overstappen|offerte|compare|comparison|alternatives?|competitors?|price|pricing|cost|cheaper|best|switch(ing)?|software|app|programma|systeem)\b`
End with what it says (ready but unreached, or the reverse) and the next levers, most effect first.

## Done when

`scripts/verify.sh https://SITE` shows every built item PASS (0 FAIL; `skip` lines are choices), all sitemap pages answer 200 and markdown with 8 parallel, `webmcp-demo.mjs` lists and runs the page's tools, the
scanner returns level 4+, tests and build are green, and the kb has a raw log entry (what happened, mistakes,
no secrets). Then rerun the scan in Al's browser for the number, and run both 100-question tests.
