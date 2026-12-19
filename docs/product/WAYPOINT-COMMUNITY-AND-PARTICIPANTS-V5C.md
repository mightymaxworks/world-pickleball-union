# V5C — community and participant experience
- The community setup always displays an accurate private/published and saved/unsaved state even after prior confirmations; transient success notices no longer mask a subsequent unsaved edit.
- The current community step is visually marked as well as aria-current. Moving to another step focuses its heading, including after saving.
- Community step and participant list/search controls target 48 CSS pixels. Filtering remains local/read-only.
- Synthetic clinic, social and festival flow includes 320, 390 and 1440 viewport tests; participant roster tests assert search, two avatars, 48px targets and no API writes while filtering.
- No database/schema, permissions, results, rankings or sporting mutation changes. Tests run only in isolated synthetic infrastructure. Manshi Cup and Harbour are protected.
- Draft until full exact-head CI and reconciliation onto actual main, then verify live deployment and read-only protected-event samples.
