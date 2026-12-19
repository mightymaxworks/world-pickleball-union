# V6B — Event Studio attention desk
Adds the evidence API to live Overview without changing scoring, publication, or schedule commands.
Ordinary upcoming fixtures only appear as planning when ready but unbooked. Action and Planning are distinct; show at most three each initially, explicit expand and refresh, 20-second refresh while visible. Team/unknown coverage and separate court conflict checks remain visible. Errors remove outdated tasks.

Match tasks navigate to the exact division and match, force a current run read and revalidate the task reason before opening the existing score, court or official panel. Stale tasks show a refresh instruction; selection does not execute a sporting command. Draw and results tasks reuse the existing division workspaces. Dirty drafts or unavailable division choices disable navigation. No schema change.

Synthetic browser acceptance opens and closes reported score attention on phone/desktop without mutating closeout, confirms exact match and touch target geometry. Combined CI and production deployment remain gated; independent human 8/88 and team/large-event acceptance still pending.
