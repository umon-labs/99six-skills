#!/usr/bin/env bash
# Checks a live site against every agent-ready item of the agent-ready-site skill, plus its health and the
# Cloudflare scanner's own verdict. Read-only: it only sends GET/DNS queries and one scan request.
#   bash verify.sh https://homevloot.app [--no-scan] [--no-health]
# No pipefail: `curl | grep -q` closes the pipe early by design and would read as a failure.
set -u
O="${1:?usage: verify.sh https://site [--no-scan] [--no-health]}"; O="${O%/}"
HOST="${O#https://}"; HOST="${HOST#www.}"
SCAN=1; HEALTH=1; for a in "$@"; do [ "$a" = --no-scan ] && SCAN=0; [ "$a" = --no-health ] && HEALTH=0; done
pass=0; fail=0
up=$(curl -s -o /dev/null -w '%{http_code}' "$O/")
[ "$up" = 200 ] || { echo "STOP  $O/ answers $up (000 = no connection / DNS). Fix that first."; exit 2; }
ok()  { printf 'PASS  %s\n' "$1"; pass=$((pass+1)); }
bad() { printf 'FAIL  %s  (%s)\n' "$1" "$2"; fail=$((fail+1)); }
hdr() { curl -s -D - -o /dev/null "$@"; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }
doh() { curl -s -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$1&type=$2"; }

r=$(curl -s "$O/robots.txt")
echo "$r" | grep -q '^Sitemap:' && ok "robots.txt names the sitemap" || bad "robots.txt sitemap" "no Sitemap: line"
echo "$r" | grep -qi '^Content-Signal:' && ok "robots.txt Content-Signal" || bad "robots.txt Content-Signal" "missing"
echo "$r" | grep -qiE '^User-agent: (GPTBot|ClaudeBot|PerplexityBot)' && ok "robots.txt names AI bots" || bad "robots.txt AI bots" "none named"

h=$(hdr -H 'Accept: text/markdown' "$O/")
echo "$h" | grep -qi '^content-type: text/markdown' && ok "markdown negotiation on /" || bad "markdown negotiation" "$(echo "$h" | grep -i '^content-type' | tr -d '\r')"
[ "$(code "$O/llms.txt")" = 200 ] && ok "llms.txt" || bad "llms.txt" "not 200"

l=$(hdr "$O/" | grep -i '^link:')
[ -n "$l" ] && ok "Link header on / ($(echo "$l" | grep -o 'rel="[^"]*"' | tr '\n' ' '))" || bad "Link header on /" "none"

s=$(curl -s -D - "$O/.well-known/search?q=test")
echo "$s" | grep -q '^# Search results for:' && ok "agent search /.well-known/search" || bad "agent search" "no '# Search results for:' heading"
curl -s "$O/" | grep -q 'name="agent:endpoint"' && ok "agent:endpoint meta tag" || bad "agent:endpoint meta" "missing in <head>"
if echo "$s" | grep -q '^# Search results for:'; then
  inj=$(curl -s "$O/.well-known/search?q=x%0A%0A%23%23%20evil%20%5Ba%5D(https://e.x)" | head -3)
  echo "$inj" | grep -qE '^## |\]\(https://e\.x' && bad "agent search echo" "query can write markdown on the page" || ok "agent search echo is cleaned"
fi

idx=$(curl -s "$O/.well-known/agent-skills/index.json")
if echo "$idx" | python3 -c 'import json,sys;json.load(sys.stdin)' 2>/dev/null; then
  url=$(echo "$idx" | python3 -c 'import json,sys;print(json.load(sys.stdin)["skills"][0]["url"])')
  want=$(echo "$idx" | python3 -c 'import json,sys;print(json.load(sys.stdin)["skills"][0]["sha256"])')
  got=$(curl -s "$url" | shasum -a 256 | cut -d' ' -f1)
  [ "$want" = "$got" ] && ok "agent skills index, sha256 matches" || bad "agent skill sha256" "index $want, served $got"
else bad "agent skills index" "no JSON at /.well-known/agent-skills/index.json"; fi

hdr "$O/.well-known/api-catalog" | grep -qi '^content-type: application/linkset+json' && ok "API catalog (RFC 9727)" || bad "API catalog" "missing or wrong type"
[ "$(code "$O/openapi.json")" = 200 ] && ok "openapi.json" || bad "openapi.json" "not 200 (fine only if no API is listed)"
hdr "$O/.well-known/ai-catalog.json" | grep -qi '^access-control-allow-origin: \*' && ok "ARD ai-catalog.json with CORS *" || bad "ai-catalog.json" "missing or no CORS *"
curl -s "$O/.well-known/ai-catalog.json" | python3 -c 'import json,sys;d=json.load(sys.stdin);assert d["host"]["identifier"] and all(e["identifier"].startswith("urn:air:") and (("url" in e)!=("data" in e)) for e in d["entries"])' 2>/dev/null && ok "ai-catalog fields (identifier, host.identifier, one url)" || bad "ai-catalog fields" "needs identifier / host.identifier / exactly one url or data per entry"
p=$(curl -s "$O/.well-known/poppy.json")
echo "$p" | python3 -c "import json,sys;d=json.load(sys.stdin);assert d['protocol_version']=='0.1' and d['organization']['domain'].removeprefix('www.')=='$HOST'" 2>/dev/null && ok "poppy.json" || bad "poppy.json" "missing or domain mismatch"
curl -s "$O/" | grep -q 'agent-tools\|modelContext\|toolname=' && ok "WebMCP hints in page (confirm with webmcp-demo.mjs)" || echo "INFO  WebMCP: not visible in the home HTML; run scripts/webmcp-demo.mjs $O"

# 12 MCP server + card: the card must point at a server that really answers initialize and tools/list.
card=$(curl -s "$O/.well-known/mcp/server-card.json")
ep=$(echo "$card" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d["transport"]["endpoint"])' 2>/dev/null)
if [ -z "$ep" ]; then
  bad "MCP server card" "no /.well-known/mcp/server-card.json with transport.endpoint (item 12 not built)"
else
  case "$ep" in http*) ;; *) ep="$O$ep";; esac
  ok "MCP server card -> $ep"
  mcp() { curl -s -X POST "$ep" -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -H "origin: $O" -d "$1"; }
  # A server may answer as plain JSON or as one SSE "data:" line; take the JSON either way.
  js() { python3 -c 'import json,sys;t=sys.stdin.read();t=next((l[5:] for l in t.splitlines() if l.startswith("data:")),t);print(json.loads(t)'"$1"')' 2>/dev/null; }
  sv=$(mcp '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"verify.sh","version":"1"}}}' | js '["result"]["serverInfo"]["name"]')
  [ -n "$sv" ] && ok "MCP initialize answers (server: $sv)" || bad "MCP initialize" "no result.serverInfo from $ep"
  tl=$(mcp '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | js '["result"]["tools"]' | python3 -c 'import ast,sys;print(", ".join(t["name"] for t in ast.literal_eval(sys.stdin.read())))' 2>/dev/null)
  [ -n "$tl" ] && ok "MCP tools/list: $tl" || bad "MCP tools/list" "no tools from $ep"
fi

a=$(doh "_index._agents.$HOST" HTTPS | python3 -c 'import json,sys;print(len(json.load(sys.stdin).get("Answer",[])))')
[ "$a" -gt 0 ] && ok "DNS-AID _index._agents.$HOST" || bad "DNS-AID" "no HTTPS record at _index._agents.$HOST"
ds=$(doh "$HOST" DS | python3 -c 'import json,sys;print(len(json.load(sys.stdin).get("Answer",[])))')
[ "$ds" -gt 0 ] && ok "DNSSEC (DS at the registry)" || bad "DNSSEC" "no DS record yet (just enabled? the registry can take hours)"

if [ $HEALTH = 1 ]; then
  urls=$(curl -s "$O/sitemap.xml" | grep -o '<loc>[^<]*' | sed 's/<loc>//')
  n=$(echo "$urls" | grep -c .)
  [ "$n" -eq 0 ] && bad "health" "no sitemap.xml pages found" && urls=""
  [ "$n" -gt 0 ] && res=$(echo "$urls" | xargs -P 8 -n 1 curl -s -o /dev/null -w '%{http_code}\n' | sort | uniq -c | tr '\n' ' ')
  [ "$n" -gt 0 ] && { echo "$res" | grep -qE ' (5[0-9]{2}|4[0-9]{2}) ' && bad "health: $n sitemap pages, 8 at once" "$res" || ok "health: $n sitemap pages, 8 at once: $res"; }
  # 2 Markdown negotiation on EVERY page, not only the home page.
  if [ "$n" -gt 0 ]; then
    nomd=$(echo "$urls" | xargs -P 8 -n 1 sh -c 'curl -s -D - -o /dev/null -H "Accept: text/markdown" "$0" | grep -qi "^content-type: text/markdown" || echo "$0"')
    [ -z "$nomd" ] && ok "markdown negotiation on all $n sitemap pages" || bad "markdown negotiation on every page" "$(echo "$nomd" | grep -c .) of $n not markdown, e.g. $(echo "$nomd" | head -2 | tr '\n' ' ')"
  fi
  hdr "$O/" | grep -qi 'x-nextjs-cache: MISS' && bad "page cache" "x-nextjs-cache MISS: every visit re-renders (see Hosting)" || true
fi

if [ $SCAN = 1 ]; then
  curl -s -X POST https://isitagentready.com/api/scan -H 'content-type: application/json' -d "{\"url\":\"$O\"}" | python3 -c '
import json,sys
d=json.load(sys.stdin)
# Scanner items the skill does not build on purpose ("declare only what is real"): shown as a choice, not a miss.
SKIP={"discovery.oauthDiscovery":"no OAuth server","discovery.oauthProtectedResource":"no OAuth-protected API",
 "discovery.authMd":"no sign-in for agents","discovery.a2aAgentCard":"no A2A agent","botAccessControl.webBotAuth":"no signed bots",
 "commerce.x402":"no agent payments","commerce.mpp":"no agent payments","commerce.ucp":"no agent checkout",
 "commerce.acp":"no agent checkout","commerce.ap2":"no agent payments"}
def walk(o,path=""):
  if isinstance(o,dict):
    st=o.get("status")
    if isinstance(st,str) and path.count(".")>=2:
      k=path[1:].removeprefix("checks.")
      if st!="pass" and k in SKIP: print("SCAN  %-14s %s  (skipped on purpose: %s)" % ("skip", k, SKIP[k]))
      else: print("SCAN  %-14s %s" % (st, k))
    for k,v in o.items(): walk(v,path+"."+k)
walk(d.get("checks",d))
print("SCAN  level:", d.get("level"), d.get("levelName"))' 2>/dev/null || echo "INFO  scanner API did not answer"
fi
echo "---- $pass pass, $fail fail"
