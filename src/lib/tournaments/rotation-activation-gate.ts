// Only never-published private events or the current, explicitly enabled mixed
// programme may activate reservations. Keep the former publication-history
// exclusion intact for every other event. The publication state is also part
// of the source receipt, so an intervening publish invalidates a saved plan.
export const rotationActivationPublicationPredicate=`(
 (e.published_json IS NULL AND e.published_revision IS NULL
   AND NOT EXISTS(SELECT 1 FROM wpu_studio_event_audit audit WHERE audit.event_id=e.id AND audit.action IN ('published','unpublished')))
 OR (e.published_revision=e.revision AND json_extract(e.published_json,'$.mixedRotationProgrammeVersion')=1
   AND json_extract(e.published_json,'$.rotationVerifiedVersion') IS NULL
   AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='wpu_rotation_mixed_programme_guard')
   AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='wpu_rotation_division_result_editions')
   AND EXISTS(SELECT 1 FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.kind')<>'rotational-doubles')
   AND (SELECT count(*) FROM json_each(e.published_json,'$.programme.divisions') d WHERE json_extract(d.value,'$.id')=r.division_id
     AND json_extract(d.value,'$.kind')='rotational-doubles' AND json_extract(d.value,'$.format')='rotational-doubles')=1)
)`;
