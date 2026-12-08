import Fuse from 'fuse.js';
import { latinDigits, t } from '../i18n';
import { kcalForGrams } from './nutrition';
import type { Diet, FoodItem, ISODate, Lang, Meal, MealItem } from './types';

// The food database writes Marathi names and measures in Devanagari digits ("१ नग (४० ग्रॅ)"); they are shown in the digits of
// the count beside them ("3 × 1 नग (40 ग्रॅ)"), as every number in the app is written. A food of the person's own too.
export function foodName(food: FoodItem, lang: Lang): string {
  if (lang === 'mr') return latinDigits(food.name_mr || food.name_en);
  if (lang === 'hi') return latinDigits(food.name_hi || food.name_en);
  return food.name_en;
}

export function portionLabel(p: FoodItem['portions'][number], lang: Lang): string {
  if (lang === 'mr') return latinDigits(p.label_mr || p.label_en);
  if (lang === 'hi') return latinDigits(p.label_hi || p.label_en);
  return p.label_en;
}

/** A measure's name in the person's language: one of the food's own portions, else the household measure ("1 big spoon ≈ 15 g"). */
export function measureName(food: FoodItem, unit: string, lang: Lang): string {
  const own = food.portions.find((p) => p.unit === unit);
  return own ? portionLabel(own, lang) : t(lang, `measure_${unit}`);
}

/** A portion's unit on its own, as a chip shows it ("वाटी" for katori in Marathi); a unit with no word of its own stays as it is. */
export function unitName(unit: string, lang: Lang): string {
  const key = `unit_${unit}`;
  const word = t(lang, key);
  return word === key ? unit : word;
}

/** A measure the food's own portion gives in ml ("1 cup (150 ml)"), so its amount box says ml, not g: the database counts a drink's ml as its grams. */
export function inMl(food: FoodItem, unit: string): boolean {
  const own = food.portions.find((p) => p.unit === unit);
  return !!own && /\d\s*ml\b/i.test(own.label_en);
}

export function defaultPortion(food: FoodItem) {
  return food.portions.find((p) => p.unit === food.default_portion) ?? food.portions[0];
}

const EGG_NAME = /\begg\b|\bomelet|अंड/i;

/** How a dish is made: dry (sukhi, koradi), gravy (patal, rassa), usal or dal. Decides oil, water and calories. */
export type DishStyle = 'dry' | 'gravy' | 'usal' | 'dal';
export const DISH_STYLES: DishStyle[] = ['dry', 'gravy', 'usal', 'dal'];

export function styleOf(f: FoodItem): DishStyle | null {
  return (DISH_STYLES.find((s) => f.tags.includes(s)) as DishStyle | undefined) ?? null;
}

/** A pictogram per kind of food. Photos of 230 dishes would be heavy and need the internet; these read at a glance. */
export function foodIcon(f: FoodItem): string {
  const style = styleOf(f);
  if (style === 'dry') return '🥬';
  if (style === 'gravy') return '🍲';
  if (style === 'usal') return '🫘';
  if (style === 'dal') return '🥣';
  if (/rice|bhaat|bhat|pulao|biryani|khichdi/i.test(f.name_en)) return '🍚';
  switch (f.category) {
    case 'grain': return '🫓';
    case 'fruit': return '🍎';
    case 'dairy': return '🥛';
    case 'beverage': return '🥤';
    case 'sweet': return '🍮';
    case 'snack': return '🍿';
    case 'dryfruit': return '🥜';
    case 'vegetable': return '🥕';
    case 'fast_food': return '🍔';
    case 'nonveg': return '🍗';
    default: return '🍽️';
  }
}

export function isNonVeg(f: FoodItem): boolean {
  return f.category === 'nonveg' || f.tags.includes('nonveg');
}

export function isEgg(f: FoodItem): boolean {
  return f.tags.includes('egg') || EGG_NAME.test(`${f.name_en} ${f.name_mr} ${f.name_hi}`);
}

/** The food list a person should see at all, given what they eat. */
export function foodsForDiet(foods: FoodItem[], diet: Diet): FoodItem[] {
  if (diet === 'nonveg') return foods;
  return foods.filter((f) => !isNonVeg(f) && (diet === 'egg' || !isEgg(f)));
}

/**
 * Household measures anyone can picture, for foods whose own portions do not
 * fit what is on the plate. Grams are typical cooked weights.
 */
export const MEASURES: { unit: string; grams: number }[] = [
  { unit: 'bowl', grams: 150 },
  { unit: 'half_bowl', grams: 75 },
  { unit: 'spoon_big', grams: 15 },
  { unit: 'spoon_small', grams: 5 },
  { unit: 'glass', grams: 220 },
  { unit: 'handful', grams: 30 },
];

const COUNT_UNITS = ['piece', 'slice', 'small', 'medium', 'large'];

/** Chapati, idli, an apple: things you count. A bowl of chapati is not a thing. */
export function isCountable(f: FoodItem): boolean {
  return f.portions.some((p) => COUNT_UNITS.includes(p.unit));
}

export type Measure = { unit: string; grams: number; own: boolean };

/** The food's own portions, then household measures where they make sense: none for countable foods, a glass only for drinks. */
export function measuresFor(f: FoodItem): Measure[] {
  const own: Measure[] = f.portions.map((p) => ({ unit: p.unit, grams: p.grams, own: true }));
  if (isCountable(f)) return own;
  const extra = MEASURES.filter((m) => !f.portions.some((p) => p.unit === m.unit) && (m.unit !== 'glass' || ['beverage', 'dairy'].includes(f.category))).map((m) => ({ ...m, own: false }));
  return [...own, ...extra];
}

let cached: { list: FoodItem[]; fuse: Fuse<FoodItem> } | null = null;

export function buildIndex(foods: FoodItem[]) {
  const fuse = new Fuse(foods, {
    keys: [
      { name: 'name_en', weight: 3 },
      { name: 'name_mr', weight: 3 },
      { name: 'name_hi', weight: 3 },
      { name: 'aliases', weight: 3 },
      { name: 'tags', weight: 1 },
      { name: 'category', weight: 0.5 },
    ],
    threshold: 0.4,
    ignoreLocation: true,
    minMatchCharLength: 2,
    // The add sheet drops far-fetched matches by this score (findFoods); the other searches ignore it.
    includeScore: true,
  });
  cached = { list: foods, fuse };
  return cached;
}

export function searchFoods(foods: FoodItem[], query: string, limit = 25): FoodItem[] {
  if (!cached || cached.list !== foods) buildIndex(foods);
  const q = query.trim();
  if (!q) return foods.slice(0, limit);
  return cached!.fuse.search(q, { limit }).map((r) => r.item);
}

/** Turn a food plus a portion count into a meal line with real numbers. */
export function toMealItem(food: FoodItem, grams: number, estimated = false): MealItem {
  const n = kcalForGrams(food, grams);
  return {
    foodId: food.id,
    name_en: food.name_en,
    name_mr: food.name_mr,
    grams: Math.round(grams),
    kcal: n.kcal,
    protein: n.protein,
    carbs: n.carbs,
    fat: n.fat,
    estimated,
  };
}

/**
 * Match a name the vision model returned against the database. Calories then
 * come from the database, not the model, whenever a match exists.
 */
export function resolveByName(foods: FoodItem[], name: string): FoodItem | null {
  const hits = searchFoods(foods, name, 1);
  return hits[0] ?? null;
}

/** The same item at a different weight. Used when a logged line has no database food behind it. */
export function scaleMealItem(item: MealItem, grams: number): MealItem {
  const ratio = item.grams > 0 ? grams / item.grams : 0;
  const r1 = (n: number) => Math.round(n * ratio * 10) / 10;
  return { ...item, grams: Math.round(grams), kcal: Math.round(item.kcal * ratio), protein: r1(item.protein), carbs: r1(item.carbs), fat: r1(item.fat) };
}

/** Database foods logged since `sinceDate`, most often first. Feeds the "recent" row. */
export function recentFoodIds(meals: Meal[], sinceDate: ISODate, limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const m of meals) {
    if (m.date < sinceDate) continue;
    for (const it of m.items) if (it.foodId) counts.set(it.foodId, (counts.get(it.foodId) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

/** Meal options that fit inside the remaining budget, best protein first. */
export function suggestMeals(
  foods: FoodItem[],
  kcalMax: number,
  opts: { vegOnly?: boolean; noEgg?: boolean; minKcal?: number; /** Foods ticked as at home, put first (core/pantry.ts). */ home?: Set<string> } = {},
): { food: FoodItem; grams: number; kcal: number; protein: number }[] {
  const minKcal = opts.minKcal ?? 150;
  const home = opts.home ?? new Set<string>();
  const out: { food: FoodItem; grams: number; kcal: number; protein: number }[] = [];
  for (const f of foods) {
    // Category matters as much as the tag: a dish can be nonveg without being tagged.
    if (opts.vegOnly && (f.tags.includes('nonveg') || f.category === 'nonveg')) continue;
    if (opts.noEgg && (f.tags.includes('egg') || /\begg\b|अंड/i.test(f.name_en + f.name_mr + f.name_hi))) continue;
    if (['beverage', 'sweet'].includes(f.category)) continue;
    const p = defaultPortion(f);
    if (!p) continue;
    const n = kcalForGrams(f, p.grams);
    if (n.kcal <= kcalMax && n.kcal >= minKcal) out.push({ food: f, grams: p.grams, kcal: n.kcal, protein: n.protein });
  }
  return out.sort((a, b) => Number(home.has(b.food.id)) - Number(home.has(a.food.id)) || b.protein - a.protein).slice(0, 12);
}

/** How close a match must be for the add sheet, 0 exact to 1 anything. "poha" against chikoo (by its alias "sapota") scores about 0.59. */
export const MATCH_CUTOFF = 0.5;
/** With nothing that close, the nearest few under this score are shown instead: "misal paav" finds misal pav at about 0.7. */
export const LOOSE_CUTOFF = 0.8;
const LOOSE_LIMIT = 8;

/**
 * The add sheet's search: the closest matches first, without the far-fetched
 * ones. A misspelling with no close match shows the nearest few instead of an
 * empty list. A blank search finds nothing.
 */
export function findFoods(foods: FoodItem[], query: string, limit = 30): FoodItem[] {
  const q = query.trim();
  if (!q) return [];
  if (!cached || cached.list !== foods) buildIndex(foods);
  const hits = cached!.fuse.search(q, { limit });
  const close = hits.filter((r) => (r.score ?? 1) < MATCH_CUTOFF);
  const shown = close.length > 0 ? close : hits.filter((r) => (r.score ?? 1) < LOOSE_CUTOFF).slice(0, LOOSE_LIMIT);
  return shown.map((r) => r.item);
}

/**
 * A logged item's name in the person's language: the food's own name when it
 * is in the database; otherwise what was logged, Marathi for Marathi and
 * English for the rest (a logged item has no Hindi name of its own).
 */
export function itemName(item: Pick<MealItem, 'foodId' | 'name_en' | 'name_mr'>, foods: FoodItem[], lang: Lang): string {
  const f = item.foodId ? foods.find((x) => x.id === item.foodId) : undefined;
  if (f) return foodName(f, lang);
  return lang === 'mr' ? latinDigits(item.name_mr || item.name_en) : item.name_en;
}
