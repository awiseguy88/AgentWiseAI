#!/bin/sh
set -eu

BASE_URL="${BASE_URL:-http://localhost:3000}"
echo "Waiting for $BASE_URL ..."
for i in $(seq 1 60); do
  if curl -fsS "$BASE_URL/api/health" >/dev/null 2>&1; then
    echo "Service is up"
    break
  fi
  sleep 2
  if [ "$i" -eq 60 ]; then echo "Service did not start"; exit 1; fi
done

echo "== Acceptance 1: change prompt -> new hash, CI posts passing eval, promote updates staging pointer, audit entry =="
YAML1='
metadata:
  name: billing-agent
  version: 1.0.0
  description: Test
prompts:
  system: "You are a billing agent v1."
model:
  id: gpt-4o-mini
limits:
  max_turns: 5
policy:
  eval_threshold: 0.8
'
YAML2='
metadata:
  name: billing-agent
  version: 1.0.0
  description: Test
prompts:
  system: "You are a billing agent v2 updated."
model:
  id: gpt-4o-mini
limits:
  max_turns: 5
policy:
  eval_threshold: 0.8
'

IMP1=$(curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML1" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import")
HASH1=$(echo "$IMP1" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
echo "v1 hash: $HASH1"

IMP2=$(curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML2" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import")
HASH2=$(echo "$IMP2" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
echo "v2 hash: $HASH2"
if [ "$HASH1" = "$HASH2" ]; then echo "FAIL: changed prompt must produce new hash"; exit 1; fi
echo "Prompt change produced new hash: OK"

# CI posts passing eval
curl -fsS -H 'Content-Type: application/json' \
  -d '{"passed":true,"score":0.92,"threshold":0.8,"runner":"ci","run_id":"docker-run-001"}' \
  "$BASE_URL/api/releases/billing-agent/1.0.0/eval" >/dev/null
echo "CI posted passing eval"

# Promote to staging
PROMO=$(curl -fsS -H 'Content-Type: application/json' \
  -d "{\"name\":\"billing-agent\",\"version\":\"1.0.0\",\"actor\":\"reviewer-1\",\"reason\":\"passing evals\"}" \
  "$BASE_URL/api/pointers/staging/promote")
PROMO_HASH=$(echo "$PROMO" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
if [ "$PROMO_HASH" != "$HASH2" ]; then echo "FAIL: staging pointer should be new hash"; exit 1; fi
echo "Promoted to staging: $PROMO_HASH"

# Check audit
AUDIT=$(curl -fsS "$BASE_URL/api/audit")
echo "$AUDIT" | python3 -c "
import sys,json
a=json.load(sys.stdin)
found=any(x['action']=='promote' and x['environment']=='staging' and x['content_hash']=='$PROMO_HASH' for x in a)
assert found, 'promote audit entry not found'
print('Audit entry recorded')
"
echo "Acceptance 1 OK"

echo "== Acceptance 2: failing eval blocked from production, previous prod pointer unchanged =="
YAML_GOOD='
metadata:
  name: billing-agent
  version: 1.0.0
  description: Good
prompts:
  system: "You are a good billing agent."
model:
  id: gpt-4o-mini
limits:
  max_turns: 5
policy:
  eval_threshold: 0.8
'
YAML_BAD='
metadata:
  name: billing-agent
  version: 1.0.0
  description: Bad
prompts:
  system: "You are a bad billing agent."
model:
  id: gpt-4o-mini
limits:
  max_turns: 5
policy:
  eval_threshold: 0.8
'

# Set production to good state first
curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML_GOOD" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import" >/dev/null
curl -fsS -H 'Content-Type: application/json' \
  -d '{"passed":true,"score":0.95,"threshold":0.8}' \
  "$BASE_URL/api/releases/billing-agent/1.0.0/eval" >/dev/null
curl -fsS -H 'Content-Type: application/json' \
  -d '{"name":"billing-agent","version":"1.0.0","actor":"prod-admin","reason":"initial"}' \
  "$BASE_URL/api/pointers/production/promote" >/dev/null
PROD_BEFORE=$(curl -fsS "$BASE_URL/api/pointers/production" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
echo "Prod before: $PROD_BEFORE"

# Bad bundle with failing eval
curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML_BAD" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import" >/dev/null
curl -fsS -H 'Content-Type: application/json' \
  -d '{"passed":false,"score":0.45,"threshold":0.8}' \
  "$BASE_URL/api/releases/billing-agent/1.0.0/eval" >/dev/null

# Attempt to promote to production -> should fail
BLOCKED=$(curl -s -H 'Content-Type: application/json' \
  -d '{"name":"billing-agent","version":"1.0.0","actor":"prod-admin","reason":"bad"}' \
  "$BASE_URL/api/pointers/production/promote")
BLOCKED_STATUS=$(echo "$BLOCKED" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error','')[:50])")
if [ -z "$BLOCKED_STATUS" ]; then echo "FAIL: promotion should have been blocked"; exit 1; fi
echo "Blocked promotion: $BLOCKED_STATUS"

PROD_AFTER=$(curl -fsS "$BASE_URL/api/pointers/production" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
if [ "$PROD_AFTER" != "$PROD_BEFORE" ]; then echo "FAIL: prod pointer changed"; exit 1; fi
echo "Prod unchanged: $PROD_AFTER"
echo "Acceptance 2 OK"

echo "== Acceptance 3: rollback restores prior prod pointer and records who/when/why =="
# Promote v1 first
curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML_GOOD" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import" >/dev/null
curl -fsS -H 'Content-Type: application/json' \
  -d '{"passed":true,"score":0.92,"threshold":0.8}' \
  "$BASE_URL/api/releases/billing-agent/1.0.0/eval" >/dev/null
P1=$(curl -fsS -H 'Content-Type: application/json' \
  -d '{"name":"billing-agent","version":"1.0.0","actor":"admin","reason":"first"}' \
  "$BASE_URL/api/pointers/production/promote")
HASH_FIRST=$(echo "$P1" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")

# Promote different content (same version)
YAML_UPDATED='
metadata:
  name: billing-agent
  version: 1.0.0
  description: Updated
prompts:
  system: "You are an updated billing agent."
model:
  id: gpt-4o-mini
limits:
  max_turns: 5
policy:
  eval_threshold: 0.8
'
curl -fsS -H 'Content-Type: application/json' \
  -d "{\"yaml\": $(echo "$YAML_UPDATED" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))'), \"created_by\":\"ci-bot\", \"source\":\"webhook\"}" \
  "$BASE_URL/api/bundles/import" >/dev/null
curl -fsS -H 'Content-Type: application/json' \
  -d '{"passed":true,"score":0.90,"threshold":0.8}' \
  "$BASE_URL/api/releases/billing-agent/1.0.0/eval" >/dev/null
P2=$(curl -fsS -H 'Content-Type: application/json' \
  -d '{"name":"billing-agent","version":"1.0.0","actor":"admin","reason":"second"}' \
  "$BASE_URL/api/pointers/production/promote")
HASH_SECOND=$(echo "$P2" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
echo "First: $HASH_FIRST, Second: $HASH_SECOND"
if [ "$HASH_FIRST" = "$HASH_SECOND" ]; then echo "FAIL: hashes should differ"; exit 1; fi

# Rollback
ROLLBACK=$(curl -fsS -H 'Content-Type: application/json' \
  -d '{"actor":"oncall-1","reason":"incident recovery"}' \
  "$BASE_URL/api/pointers/production/rollback")
RESTORED=$(echo "$ROLLBACK" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
if [ "$RESTORED" != "$HASH_FIRST" ]; then echo "FAIL: rollback should restore first hash"; exit 1; fi
echo "Restored: $RESTORED"

# Check active pointer
PROD_NOW=$(curl -fsS "$BASE_URL/api/pointers/production" | python3 -c "import sys,json; print(json.load(sys.stdin)['content_hash'])")
if [ "$PROD_NOW" != "$HASH_FIRST" ]; then echo "FAIL: active pointer should match restored"; exit 1; fi

# Check audit for who/when/why
AUDIT2=$(curl -fsS "$BASE_URL/api/audit")
echo "$AUDIT2" | python3 -c "
import sys,json
a=json.load(sys.stdin)
rb=[x for x in a if x['action']=='rollback' and x['environment']=='production']
assert len(rb)>0, 'no rollback audit entry'
assert rb[0]['actor']=='oncall-1', 'wrong actor'
assert rb[0]['reason']=='incident recovery', 'wrong reason'
assert rb[0]['created_at'], 'missing timestamp'
print('Rollback audit: who/when/why recorded')
"
echo "Acceptance 3 OK"

echo ""
echo "All Docker Compose smoke checks passed"