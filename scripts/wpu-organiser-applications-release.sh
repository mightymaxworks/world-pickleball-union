#!/usr/bin/env bash
# Add only the reviewed organiser application schema. Do not grant access or edit events.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# != 1 || ( "$1" != inspect && "$1" != prepare ) ]]; then
  echo 'Usage: wpu-organiser-applications-release.sh inspect|prepare' >&2
  exit 2
fi
readonly database=f245a594-0932-41b9-b255-aeaa1300b639
readonly file=wpu-organiser-applications-v1.sql
sha=$(sha256sum "database/$file" | cut -d' ' -f1)
jq -e --arg db "$database" '[.d1_databases[] | select(.binding=="WPU_DB" and .database_id==$db)] | length==1' wrangler.jsonc >/dev/null
d1() { node_modules/.bin/wrangler d1 execute "$database" --remote --json "$@"; }
scalar() {
  d1 --command "$1" | jq -er 'if length==1 and .[0].success and (.[0].results|length)==1 then .[0].results[0].n else error("D1 query failed") end'
}
objects="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name IN ('wpu_organiser_pilot_invites','wpu_organiser_applications','wpu_organiser_application_audit')) OR
  (type='trigger' AND tbl_name='wpu_organiser_applications' AND name IN ('wpu_organiser_app_created','wpu_organiser_app_updated')) OR
  (type='index' AND tbl_name='wpu_organiser_applications' AND name='wpu_organiser_apps_pending');"
registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$file'),'missing') AS n;"
[[ "$(scalar "SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_accounts','wpu_auth_emails','wpu_player_profiles','wpu_role_assignments','wpu_organisations','wpu_schema_migrations','wpu_inquiries','wpu_studio_events','wpu_organisation_intake_reviewers','wpu_federation_publishers');")" == 10 ]]
logged=$(scalar "$registry")
if [[ "$logged" == missing ]]; then
  [[ "$(scalar "$objects")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Organiser application schema is pending.'; exit 0; fi
  node_modules/.bin/wrangler d1 time-travel info "$database"
  batch=$(mktemp)
  trap 'rm -f "$batch"' EXIT
  cat "database/$file" > "$batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$file" "$sha" >> "$batch"
  d1 --yes --file "$batch" >/dev/null
fi
[[ "$(scalar "$registry")" == "$sha" && "$(scalar "$objects")" == 6 ]]
for table in wpu_organiser_pilot_invites wpu_organiser_applications wpu_organiser_application_audit; do
  d1 --command "PRAGMA foreign_key_check($table);" |
    jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
done
echo 'Organiser application schema verified. No access was granted and no event was edited.'
