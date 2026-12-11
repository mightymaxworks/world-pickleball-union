#!/usr/bin/env bash
# Adds an optional column without changing listings, moderation or event records.
set -euo pipefail
cd "$(dirname "$0")/.."
readonly database=f245a594-0932-41b9-b255-aeaa1300b639
file=wpu-community-cover-v1.sql
sha=$(sha256sum "database/$file" | cut -d' ' -f1)
jq -e --arg db "$database" '[.d1_databases[] | select(.binding=="WPU_DB" and .database_id==$db)] | length==1' wrangler.jsonc >/dev/null
d1() { node_modules/.bin/wrangler d1 execute "$database" --remote --json "$@"; }
scalar() {
  d1 --command "$1" | jq -er 'if length==1 and .[0].success and (.[0].results|length)==1 then .[0].results[0].n else error("D1 query failed") end'
}
registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$file'),'missing') AS n;"
expected="SELECT count(*) AS n FROM pragma_table_info('wpu_community_listings') WHERE name='cover' AND type='TEXT';"
logged=$(scalar "$registry")
if [[ "$logged" == missing ]]; then
  [[ "$(scalar "$expected")" == 0 ]]
  batch=$(mktemp)
  trap 'rm -f "$batch"' EXIT
  cat "database/$file" > "$batch"
  printf '\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('\''%s'\'','\''%s'\'');\n' "$file" "$sha" >> "$batch"
  d1 --yes --file "$batch" >/dev/null
fi
[[ "$(scalar "$registry")" == "$sha" && "$(scalar "$expected")" == 1 ]]
echo 'Community image schema verified. No existing event or listing was changed.'
