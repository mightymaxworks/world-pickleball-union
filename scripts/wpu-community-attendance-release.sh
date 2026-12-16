#!/usr/bin/env bash
# Add the pilot attendance tables to the verified WPU D1 database.
set -euo pipefail
cd "$(dirname "$0")/.."
readonly database=f245a594-0932-41b9-b255-aeaa1300b639
file=wpu-community-attendance-v1.sql
sha=$(sha256sum "database/$file" | cut -d' ' -f1)
jq -e --arg db "$database" '[.d1_databases[] | select(.binding=="WPU_DB" and .database_id==$db)] | length==1' wrangler.jsonc >/dev/null
d1() { node_modules/.bin/wrangler d1 execute "$database" --remote --json "$@"; }
scalar() {
  d1 --command "$1" | jq -er 'if length==1 and .[0].success and (.[0].results|length)==1 then .[0].results[0].n else error("D1 query failed") end'
}
registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$file'),'missing') AS n;"
objects="SELECT count(*) AS n FROM sqlite_master WHERE name IN ('wpu_community_registration','wpu_community_attendance','wpu_community_attendance_event','wpu_community_archive_guard','wpu_community_publication_guard','wpu_community_registration_reset');"
dependencies="SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_accounts','wpu_studio_events','wpu_studio_event_archives');"
[[ "$(scalar "$dependencies")" == 3 ]]
logged=$(scalar "$registry")
if [[ "$logged" == missing ]]; then
  [[ "$(scalar "$objects")" == 0 ]]
  batch=$(mktemp)
  trap 'rm -f "$batch"' EXIT
  cat "database/$file" > "$batch"
  printf '\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('\''%s'\'','\''%s'\'');\n' "$file" "$sha" >> "$batch"
  d1 --yes --file "$batch" >/dev/null
fi
[[ "$(scalar "$registry")" == "$sha" && "$(scalar "$objects")" == 6 ]]
echo 'Community attendance schema verified.'
