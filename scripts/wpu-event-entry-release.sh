#!/usr/bin/env bash
# Additive schema only. No review grants, decisions or event publication.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# != 1 || ( "$1" != inspect && "$1" != prepare ) ]]; then
  echo 'Usage: wpu-event-entry-release.sh inspect|prepare' >&2
  exit 2
fi
readonly database=f245a594-0932-41b9-b255-aeaa1300b639
readonly file=wpu-event-entries-v1.sql
sha=$(sha256sum "database/$file" | cut -d' ' -f1)
jq -e --arg db "$database" '[.d1_databases[] | select(.binding=="WPU_DB" and .database_id==$db)] | length==1' wrangler.jsonc >/dev/null
wrangler=node_modules/.bin/wrangler
d1() { "$wrangler" d1 execute "$database" --remote --json "$@"; }
scalar() {
  d1 --command "$1" | jq -er 'if length==1 and .[0].success and (.[0].results|length)==1 then .[0].results[0].n else error("D1 query failed") end'
}
expected="SELECT count(*) AS n FROM sqlite_master WHERE
 (type='table' AND name IN ('wpu_event_registration','wpu_event_entries'))
 OR (type='index' AND name IN ('idx_wpu_event_entries_inventory','idx_wpu_event_entries_lead','idx_wpu_event_entries_partner'))
 OR (type='trigger' AND name IN ('wpu_event_entry_unique_insert','wpu_event_entry_unique_partner','wpu_event_registration_published_rules'));"
registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$file'),'missing') AS n;"
[[ "$(scalar "SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('wpu_studio_events','wpu_organisations','wpu_accounts','wpu_auth_emails','wpu_role_assignments','wpu_schema_migrations','wpu_organisation_intake_reviewers','wpu_federation_publishers');")" == 8 ]]
logged=$(scalar "$registry")
if [[ "$logged" == missing ]]; then
  [[ "$(scalar "$expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Tournament registration schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  batch=$(mktemp)
  trap 'rm -f "$batch"' EXIT
  cat "database/$file" > "$batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$file" "$sha" >> "$batch"
  d1 --yes --file "$batch" >/dev/null
fi
[[ "$(scalar "$registry")" == "$sha" && "$(scalar "$expected")" == 8 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_event_entries);'   | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null

readonly setup_file=wpu-event-registration-setup-v1.sql
setup_sha=$(sha256sum "database/$setup_file" | cut -d' ' -f1)
setup_expected="SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_event_registration_setup';"
setup_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$setup_file'),'missing') AS n;"
setup_logged=$(scalar "$setup_registry")
if [[ "$setup_logged" == missing ]]; then
  [[ "$(scalar "$setup_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Private registration setup schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  setup_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "$setup_batch"' EXIT
  cat "database/$setup_file" > "$setup_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$setup_file" "$setup_sha" >> "$setup_batch"
  d1 --yes --file "$setup_batch" >/dev/null
fi
[[ "$(scalar "$setup_registry")" == "$setup_sha" && "$(scalar "$setup_expected")" == 1 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_event_registration_setup);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'Tournament registration and private setup schemas verified. No registration opened and no payment was taken.'

readonly run_file=wpu-tournament-run-v1.sql
run_sha=$(sha256sum "database/$run_file" | cut -d' ' -f1)
run_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name IN ('wpu_tournament_runs','wpu_tournament_run_audit'))
  OR (type='trigger' AND name IN ('wpu_tournament_audit_insert','wpu_tournament_audit_update'));"
run_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$run_file'),'missing') AS n;"
run_logged=$(scalar "$run_registry")
if [[ "$run_logged" == missing ]]; then
  [[ "$(scalar "$run_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Tournament run schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  run_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "$run_batch"' EXIT
  cat "database/$run_file" > "$run_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$run_file" "$run_sha" >> "$run_batch"
  d1 --yes --file "$run_batch" >/dev/null
fi
[[ "$(scalar "$run_registry")" == "$run_sha" && "$(scalar "$run_expected")" == 4 ]]
for table in wpu_tournament_runs wpu_tournament_run_audit; do
  d1 --command "PRAGMA foreign_key_check($table);" | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
done
echo 'Tournament run schema verified. No roster was locked and no results were published.'

readonly schedule_file=wpu-event-schedule-v1.sql
schedule_sha=$(sha256sum "database/$schedule_file" | cut -d' ' -f1)
schedule_expected="SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='wpu_event_schedule_drafts';"
schedule_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$schedule_file'),'missing') AS n;"
schedule_logged=$(scalar "$schedule_registry")
if [[ "$schedule_logged" == missing ]]; then
  [[ "$(scalar "$schedule_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Private schedule schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  schedule_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "$schedule_batch"' EXIT
  cat "database/$schedule_file" > "$schedule_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$schedule_file" "$schedule_sha" >> "$schedule_batch"
  d1 --yes --file "$schedule_batch" >/dev/null
fi
[[ "$(scalar "$schedule_registry")" == "$schedule_sha" && "$(scalar "$schedule_expected")" == 1 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_event_schedule_drafts);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'Private scheduling schema verified. No public event or live draw was changed.'

readonly external_file=wpu-event-external-rosters-v1.sql
external_sha=$(sha256sum "database/$external_file" | cut -d' ' -f1)
external_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name='wpu_event_external_rosters')
  OR (type='trigger' AND name IN ('wpu_external_roster_attach','wpu_external_roster_no_mixed_registration','wpu_external_roster_keep_published'));"
external_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$external_file'),'missing') AS n;"
external_logged=$(scalar "$external_registry")
if [[ "$external_logged" == missing ]]; then
  [[ "$(scalar "$external_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'External roster schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  external_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "$external_batch"' EXIT
  cat "database/$external_file" > "$external_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$external_file" "$external_sha" >> "$external_batch"
  d1 --yes --file "$external_batch" >/dev/null
fi
[[ "$(scalar "$external_registry")" == "$external_sha" && "$(scalar "$external_expected")" == 4 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_event_external_rosters);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'External roster schema verified. No event was enabled, no roster was imported, and no registration or publication changed.'

readonly archive_file=wpu-event-archive-v1.sql
archive_sha=$(sha256sum "database/$archive_file" | cut -d' ' -f1)
archive_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name='wpu_studio_event_archives')
  OR (type='trigger' AND name IN ('wpu_event_archive_apply','wpu_event_archive_no_publish'));"
archive_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$archive_file'),'missing') AS n;"
archive_logged=$(scalar "$archive_registry")
if [[ "$archive_logged" == missing ]]; then
  [[ "$(scalar "$archive_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Event archive schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  archive_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "$archive_batch"' EXIT
  cat "database/$archive_file" > "$archive_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$archive_file" "$archive_sha" >> "$archive_batch"
  d1 --yes --file "$archive_batch" >/dev/null
fi
[[ "$(scalar "$archive_registry")" == "$archive_sha" && "$(scalar "$archive_expected")" == 3 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_studio_event_archives);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'Event archive schema verified. No event was archived.'

readonly organiser_file=wpu-event-organiser-roster-v1.sql
organiser_sha=$(sha256sum "database/$organiser_file" | cut -d' ' -f1)
organiser_expected="SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name='wpu_external_roster_edit_before_lock';"
organiser_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$organiser_file'),'missing') AS n;"
organiser_logged=$(scalar "$organiser_registry")
if [[ "$organiser_logged" == missing ]]; then
  [[ "$(scalar "$organiser_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Organiser roster editing schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  organiser_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "${archive_batch:-}" "$organiser_batch"' EXIT
  cat "database/$organiser_file" > "$organiser_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$organiser_file" "$organiser_sha" >> "$organiser_batch"
  d1 --yes --file "$organiser_batch" >/dev/null
fi
[[ "$(scalar "$organiser_registry")" == "$organiser_sha" && "$(scalar "$organiser_expected")" == 1 ]]
echo 'Organiser roster editing schema verified. No event roster was changed.'

readonly claim_file=wpu-event-passport-claims-v1.sql
claim_sha=$(sha256sum "database/$claim_file" | cut -d' ' -f1)
claim_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name IN ('wpu_event_passport_claims','wpu_event_passport_claim_audit'))
  OR (type='index' AND name='idx_wpu_event_passport_claims_person')
  OR (type='trigger' AND name IN ('wpu_claim_audit_insert','wpu_claim_audit_update'))
  OR (type='view' AND name='wpu_external_claim_verified_entries');"
claim_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$claim_file'),'missing') AS n;"
claim_logged=$(scalar "$claim_registry")
if [[ "$claim_logged" == missing ]]; then
  [[ "$(scalar "$claim_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Passport claim schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  claim_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "${archive_batch:-}" "${organiser_batch:-}" "$claim_batch"' EXIT
  cat "database/$claim_file" > "$claim_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$claim_file" "$claim_sha" >> "$claim_batch"
  d1 --yes --file "$claim_batch" >/dev/null
fi
[[ "$(scalar "$claim_registry")" == "$claim_sha" && "$(scalar "$claim_expected")" == 6 ]]
echo 'Passport claim schema verified. No claims were issued and no Passport was linked.'

readonly closeout_file=wpu-event-closeout-v1.sql
closeout_sha=$(sha256sum "database/$closeout_file" | cut -d' ' -f1)
closeout_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name='wpu_event_closeouts')
  OR (type='trigger' AND name IN ('wpu_event_closeout_no_update','wpu_event_closeout_no_delete'));"
closeout_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$closeout_file'),'missing') AS n;"
closeout_logged=$(scalar "$closeout_registry")
if [[ "$closeout_logged" == missing ]]; then
  [[ "$(scalar "$closeout_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Event closeout schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  closeout_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "${archive_batch:-}" "${organiser_batch:-}" "${claim_batch:-}" "$closeout_batch"' EXIT
  cat "database/$closeout_file" > "$closeout_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$closeout_file" "$closeout_sha" >> "$closeout_batch"
  d1 --yes --file "$closeout_batch" >/dev/null
fi
[[ "$(scalar "$closeout_registry")" == "$closeout_sha" && "$(scalar "$closeout_expected")" == 3 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_event_closeouts);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'Event closeout schema verified. No event was signed off and no ranking points were awarded.'

readonly mixed_file=wpu-mixed-division-entry-v1.sql
mixed_sha=$(sha256sum "database/$mixed_file" | cut -d' ' -f1)
mixed_expected="SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name='wpu_external_roster_mode_update';"
mixed_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$mixed_file'),'missing') AS n;"
mixed_logged=$(scalar "$mixed_registry")
if [[ "$mixed_logged" == missing ]]; then
  [[ "$(scalar "$mixed_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Mixed division entry schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  mixed_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "${archive_batch:-}" "${organiser_batch:-}" "${claim_batch:-}" "${closeout_batch:-}" "$mixed_batch"' EXIT
  cat "database/$mixed_file" > "$mixed_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$mixed_file" "$mixed_sha" >> "$mixed_batch"
  d1 --yes --file "$mixed_batch" >/dev/null
fi
[[ "$(scalar "$mixed_registry")" == "$mixed_sha" && "$(scalar "$mixed_expected")" == 1 ]]
[[ "$(scalar "SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name='wpu_external_roster_no_mixed_registration' AND sql LIKE '%x.division_id=NEW.division_id%';")" == 1 ]]
echo 'Mixed division entry schema verified. No registrations or rosters were changed.'

# Install the existing append-only pilot storage. This does not create a team run
# or touch any existing event. The Worker checks the acceptance event UUID separately.
readonly team_file=wpu-private-team-tournament-v1.sql
team_sha=$(sha256sum "database/$team_file" | cut -d' ' -f1)
team_expected="SELECT count(*) AS n FROM sqlite_master WHERE
  (type='table' AND name='wpu_private_team_editions')
  OR (type='trigger' AND name IN ('wpu_private_team_editions_no_update','wpu_private_team_editions_no_delete'));"
team_registry="SELECT coalesce((SELECT sha256 FROM wpu_schema_migrations WHERE filename='$team_file'),'missing') AS n;"
team_logged=$(scalar "$team_registry")
if [[ "$team_logged" == missing ]]; then
  [[ "$(scalar "$team_expected")" == 0 ]]
  if [[ "$1" == inspect ]]; then echo 'Private team edition schema is pending.'; exit 0; fi
  "$wrangler" d1 time-travel info "$database"
  team_batch=$(mktemp)
  trap 'rm -f "${batch:-}" "${setup_batch:-}" "${run_batch:-}" "${schedule_batch:-}" "${external_batch:-}" "${archive_batch:-}" "${organiser_batch:-}" "${claim_batch:-}" "${closeout_batch:-}" "${mixed_batch:-}" "$team_batch"' EXIT
  cat "database/$team_file" > "$team_batch"
  printf "\nINSERT INTO wpu_schema_migrations(filename,sha256) VALUES('%s','%s');\n" "$team_file" "$team_sha" >> "$team_batch"
  d1 --yes --file "$team_batch" >/dev/null
fi
[[ "$(scalar "$team_registry")" == "$team_sha" && "$(scalar "$team_expected")" == 3 ]]
d1 --command 'PRAGMA foreign_key_check(wpu_private_team_editions);' | jq -e 'length==1 and .[0].success and (.[0].results | length==0)' >/dev/null
echo 'Private team edition schema verified. No event or ranking data was changed.'
