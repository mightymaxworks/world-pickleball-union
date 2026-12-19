# V5B — captain and official desk clarity

Keep assigned match actions and scoring rights as they are. Each official's
listed fixture now has one direct labelled card action, with names, venue
time, match code, division, court, and recorded state visible. The suggested
next match remains a separate action-first element. Report/start, pending
score retry, device hold/undo, desk verification and fixture permission
semantics are untouched. Keyboard entry focuses the assigned match heading;
return focuses the list. 48px direct actions and wrap-safe labels are tested.

Captain deadlines retain the existing stored absolute timestamp: clearly show
the browser device zone and, when provided, the different venue zone. Do not
claim venue time when it is unavailable. Focus the lineup editor heading
and return to the team heading on completion/back. No change in lineup
eligibility, closure, submission, privacy, reserve or substitution rules.

Acceptance: pure date helper test across midnight and two time zones, existing
mobile official reporting with one card action, explicit match code/time zone,
keyboard focus and 48px targets, existing dropped-connection receipt recovery;
existing synthetic captain reserve workflow reads the labelled deadline in
Singapore time. Full exact-head release CI required; no schema or sporting
write changes. V5C registered-player and community flows remain separate.

