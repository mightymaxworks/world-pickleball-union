import {queryD1} from "../supporters-db.ts";
// Authorisation is part of this read, not a filter on client-provided player
// IDs. No write, arbitrary event scope, public discovery, or invite token.
export const playerUpdateSourceSQL=`SELECT t.id,t.status,t.hold_until,t.created_at,
  CASE WHEN t.status='ready' OR (t.status='paying' AND t.payer_id=a.person_id) THEN 1 ELSE 0 END AS can_pay,
  e.id AS event_id,e.slug,e.published_json,t.division_id,r.division_name,r.event_date,r.time_zone
  FROM wpu_accounts a
  JOIN wpu_player_profiles pp ON pp.person_id=a.person_id
  JOIN wpu_event_entries t ON (t.lead_id=a.person_id OR t.partner_id=a.person_id)
  JOIN wpu_event_registration r ON r.event_id=t.event_id AND r.division_id=t.division_id
  JOIN wpu_studio_events e ON e.id=t.event_id AND e.published_json IS NOT NULL
  JOIN wpu_organisations o ON o.id=e.organisation_id AND o.status='verified'
  WHERE a.id=? AND a.status='active' AND EXISTS
    (SELECT 1 FROM wpu_auth_emails m WHERE m.account_id=a.id AND m.verified_at IS NOT NULL)
  ORDER BY t.created_at DESC,t.rowid DESC LIMIT 60`;
export const playerUpdateSource=(account:string)=>queryD1(playerUpdateSourceSQL,[account]);
