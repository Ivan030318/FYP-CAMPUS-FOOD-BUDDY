import type { MatchCandidate } from '../../services/matchService';

/** Keep the rest of the skip history intact when browsing a filtered deck. */
export function buddyDeck(eligible: MatchCandidate[], skipped: string[], restored?: string) {
  const hidden = new Set(skipped);
  const items = eligible.filter(match => !hidden.has(match.profile.user_id));
  const eligibleIds = new Set(eligible.map(match => match.profile.user_id));
  const history = skipped.filter(id => eligibleIds.has(id));

  // A refresh or filter change can put a higher-scored match ahead of the one just restored.
  const index = restored ? items.findIndex(match => match.profile.user_id === restored) : -1;
  if (index > 0) items.unshift(...items.splice(index, 1));

  return {
    items,
    lastSkipped: history.at(-1),
    skippedCount: history.length,
    review: () => skipped.filter(id => !eligibleIds.has(id)),
  };
}
