import type { NearbyPlace } from './nearbyPlaces';

const labels = {
  'Seafood': 'Seafood',
  'Asian Food': 'Asian',
  'Western Food': 'Western',
  'Vegetarian Food': 'Vegetarian',
  'Halal Food': 'Halal',
};
type Food = keyof typeof labels;
const known = Object.keys(labels) as Food[];

// A flexible diner accepts the other person's choices. Missing data is not consent.
export function mealPreferences(mine: string[], theirs: string[]): Food[] {
  const accepts = (choices: string[], food: Food) => choices.includes(food)
    || (choices.length === 1 && choices[0] === 'No Specific Preference');
  return known.filter(food => (mine.includes(food) || theirs.includes(food))
    && accepts(mine, food) && accepts(theirs, food));
}

function foodHint(place: NearbyPlace, food: Food) {
  const text = (place.cuisine || place.name).toLowerCase().replace(/[_-]/g, ' ');
  switch (food) {
    case 'Seafood': return /\bsea\s?food\b|海鲜|海鮮|makanan laut/.test(text);
    case 'Asian Food': return /\b(asian|malay|malaysian|chinese|japanese|indian|thai|korean|vietnamese|indonesian|sushi|ramen|mamak|nasi lemak|satay|dim sum|tom yam)\b|点心|點心|寿司/.test(text);
    case 'Western Food': return /\b(western|italian|american|french|pizza|pasta|burgers?|steakhouse|steak house)\b|西餐/.test(text);
    // Only explicit map diet tags are useful here. A restaurant name is not certification.
    case 'Vegetarian Food': return ['yes', 'only'].includes(place.vegetarian ?? '');
    case 'Halal Food': return ['yes', 'only'].includes(place.halal ?? '');
  }
}

export function rankForTwo(places: NearbyPlace[], foods: Food[], radius: number,
  metersFromBuddy?: (place: NearbyPlace) => number) {
  const rows = places.map(place => {
    const other = metersFromBuddy?.(place);
    const nearBoth = other !== undefined && other <= radius && place.distance <= radius;
    const hints = foods.filter(food => foodHint(place, food)).map(food => labels[food]);
    const reason = [nearBoth && 'Near both', ...hints].filter(Boolean).join(' · ');
    return {
      place, reason, nearBoth, foodCount: hints.length,
      // Minimise the longer trip rather than favouring whoever opens the chat.
      longest: nearBoth ? Math.max(place.distance, other) : place.distance,
    };
  });
  return rows.sort((a, b) => Number(b.nearBoth) - Number(a.nearBoth)
    || b.foodCount - a.foodCount || a.longest - b.longest
    || a.place.distance - b.place.distance || a.place.id.localeCompare(b.place.id))
    .map(({ place, reason, nearBoth, foodCount }) => ({ place, reason, nearBoth, foodCount }));
}
