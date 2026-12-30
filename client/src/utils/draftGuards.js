export function hasConflictMarkers(draft) {
  return /^[ \t]*(?:<{7}|={7}|>{7})(?:\s|$)/m.test(draft);
}

export function hasUnsavedDraft(draft, headContent, pendingMergeParent) {
  return draft !== headContent || Boolean(pendingMergeParent);
}
