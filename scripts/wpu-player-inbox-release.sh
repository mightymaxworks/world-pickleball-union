#!/usr/bin/env bash
# Additive native inbox. No scope rows are inserted by this release.
set -euo pipefail
cd "$(dirname "$0")/.."
readonly database=f245a594-0932-41b9-b255-aeaa1300b639
readonly file=wpu-player-inbox-v1.sql
sha=$(sha256sum "database/$file" | cut -d' ' -f1)
jq -e --arg db "$database" '[.d1_databases[] | select(.binding=="WPU_DB" and .database_id==$db)] | length==1' wrangler.jsonc >/dev/null
d1() { node_modules/.bin/wrangler d1 execute "$database" --remote --json "$@"; }
scalar() { d1 --command "$1" | jq -er 'if length==1 and .[0].success and (.[0].results|length)==1 then .[0].results[0].n else error("D1 query failed") end'; }
registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$file'),'missing') AS n;"
tables="SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_player_inbox_scopes','wpu_player_inbox_notices','wpu_player_inbox_receipts');"
triggers="SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ('wpu_inbox_new_fictional_event','wpu_inbox_native_entry_insert','wpu_inbox_native_entry_change','wpu_inbox_native_run_audit');"
[[ "$(scalar "SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_studio_events','wpu_event_entries','wpu_event_registration','wpu_tournament_runs','wpu_tournament_run_audit','wpu_event_schedule_drafts','wpu_schema_migrations','wpu_accounts','wpu_persons');")" == 9 ]]
logged=$(scalar "$registry")
if [[ "$logged" == missing ]]; then
  [[ "$(scalar "$tables")" == 0 && "$(scalar "$triggers")" == 0 ]]
  batch=$(mktemp)
  trap 'rm -f "$batch"' EXIT
  cat "database/$file" > "$batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$file" "$sha" >> "$batch"
  d1 --yes --file "$batch" >/dev/null
fi
[[ "$(scalar "$registry")" == "$sha" && "$(scalar "$tables")" == 3 && "$(scalar "$triggers")" == 4 ]]
for table in wpu_player_inbox_scopes wpu_player_inbox_notices wpu_player_inbox_receipts; do
  d1 --command "PRAGMA foreign_key_check($table);" | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
done
echo 'Native inbox schema verified. Migration contains no sporting row changes or scope backfill.'
