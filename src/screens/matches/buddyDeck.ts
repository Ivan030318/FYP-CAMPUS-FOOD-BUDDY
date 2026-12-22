import type { MatchCandidate } from '../../services/matchService';

// Legacy skips are plain IDs. Each new opt-in gets one fresh card per viewer.
export function skipKey({ profile }: MatchCandidate) {
  return profile.discover_again_at
    ? JSON.stringify([profile.user_id, profile.discover_again_at])
    : profile.user_id;
}

/** Keep the rest of the skip history intact when browsing a filtered deck. */
export function buddyDeck(eligible: MatchCandidate[], skipped: string[], restored?: string) {
  const hidden = new Set(skipped);
  const items = eligible.filter(match => !hidden.has(skipKey(match)));
  const eligibleIds = new Set(eligible.map(skipKey));
  const history = skipped.filter(id => eligibleIds.has(id));

  // A refresh or filter change can put a higher-scored match ahead of the one just restored.
  const index = restored ? items.findIndex(match => skipKey(match) === restored) : -1;
  if (index > 0) items.unshift(...items.splice(index, 1));

  return {
    items,
    lastSkipped: history.at(-1),
    skippedCount: history.length,
    review: () => skipped.filter(id => !eligibleIds.has(id)),
  };
}
