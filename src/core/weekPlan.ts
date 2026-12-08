import { defaultPortion } from './foods';
import { kcalForGrams } from './nutrition';
import { pattern } from './pattern';
import { avoidedFoodIds, slotTime, type PlanLine, type Routine, type RoutineSlot } from './routine';
import type { FoodItem, MealType } from './types';

/**
 * A day written down in advance: the meals, and in each meal the foods with
 * a measure and a count. The person edits a date's menu line by line
 * (core/menu.ts: bhakri for chapati, palak for methi, two pieces for three),
 * and every change shows the day's total against the target at once, so a
 * plan that quietly drifts too low is caught before it is eaten.
 *
 * Built from the routine: the weekday bhaji, the fixed fruit, nuts, tea,
 * bhel and taak; lunch and dinner are full plates. Pure functions only.
 */
export type PlanMeal = { id: string; type: MealType; time: string; lines: PlanLine[] };
export type PlanDay = { meals: PlanMeal[] };
/** Index 0 is Sunday, as Date.getDay() counts. */
export type WeekPlan = { days: PlanDay[] };

export type Role = 'bread' | 'rice' | 'bhaji' | 'dal' | 'dairy' | 'fruit' | 'nuts' | 'snack' | 'drink' | 'salad' | 'breakfast' | 'other';

export function roleOf(f: FoodItem): Role {
  if (f.tags.includes('healthy_swap') && f.category === 'veg' && /koshimbir|salad|kachumber/i.test(f.id + f.name_en)) return 'salad';
  if (f.category === 'grain') {
    if (f.tags.includes('breakfast')) return 'breakfast';
    return f.portions.some((p) => p.unit === 'piece') ? 'bread' : 'rice';
  }
  if (f.category === 'veg') return 'bhaji';
  if (f.category === 'dryfruit') return 'nuts';
  if (f.category === 'vegetable') return 'salad';
  if (f.category === 'dal' || f.tags.includes('usal')) return 'dal';
  if (f.category === 'dairy') return 'dairy';
  if (f.category === 'fruit') return 'fruit';
  if (f.category === 'beverage') return 'drink';
  if (f.category === 'snack') return /almond|walnut|badam|akrod|peanut|shengdana|chana|makhana|nut/i.test(f.id + f.name_en) ? 'nuts' : 'snack';
  return 'other';
}

export type LineInfo = { food: FoodItem; unit: string; label: string; grams: number; kcal: number; protein: number };

export function lineInfo(line: PlanLine, foods: FoodItem[], lang: 'en' | 'mr' | 'hi' = 'en'): LineInfo | null {
  const food = foods.find((f) => f.id === line.foodId);
  if (!food) return null;
  const portion = food.portions.find((p) => p.unit === line.unit) ?? defaultPortion(food);
  if (!portion) return null;
  const grams = Math.round(portion.grams * line.qty);
  const n = kcalForGrams(food, grams);
  const label = lang === 'mr' ? portion.label_mr : lang === 'hi' ? portion.label_hi : portion.label_en;
  return { food, unit: portion.unit, label, grams, kcal: n.kcal, protein: Math.round(n.protein * 10) / 10 };
}

/**
 * What lines plan in calories, each from the database, a food gone from it
 * left out: the one count behind the menu's totals, the coach, the add sheet
 * and the meal-time prompts, so they never disagree.
 */
export function plannedKcal(lines: PlanLine[], foods: FoodItem[]): number {
  return Math.round(lines.reduce((a, l) => a + (lineInfo(l, foods)?.kcal ?? 0), 0));
}

export type Totals = { kcal: number; protein: number };

export function mealTotals(meal: PlanMeal, foods: FoodItem[]): Totals {
  let kcal = 0;
  let protein = 0;
  for (const l of meal.lines) {
    const i = lineInfo(l, foods);
    if (i) {
      kcal += i.kcal;
      protein += i.protein;
    }
  }
  return { kcal: Math.round(kcal), protein: Math.round(protein) };
}

export function dayTotals(day: PlanDay, foods: FoodItem[]): Totals {
  return day.meals.reduce((a, m) => {
    const t = mealTotals(m, foods);
    return { kcal: a.kcal + t.kcal, protein: a.protein + t.protein };
  }, { kcal: 0, protein: 0 });
}

export type DayStatus = 'low' | 'under' | 'on' | 'over';

/** Below the floor or 15% under is "low": too little to keep muscle and the mood that keeps a plan going. */
export function dayStatus(kcal: number, target: number, floor: number): DayStatus {
  if (kcal < floor || kcal < target * 0.85) return 'low';
  if (kcal < target * 0.95) return 'under';
  if (kcal <= target * 1.05) return 'on';
  return 'over';
}

/** A sensible starting line for a food: a piece count for breads, its default measure otherwise. */
export function lineFor(food: FoodItem, qty?: number): PlanLine {
  const role = roleOf(food);
  const piece = food.portions.find((p) => p.unit === 'piece');
  if (role === 'bread' && piece) return { foodId: food.id, unit: 'piece', qty: qty ?? 2 };
  const p = defaultPortion(food);
  return { foodId: food.id, unit: p?.unit ?? food.default_portion, qty: qty ?? 1 };
}

export type Swap = { line: PlanLine; kcal: number; diff: number };

/**
 * What can take a line's place: the same kind of food (another bread for a
 * bread, another bhaji for a bhaji), in the same count where that makes
 * sense, with the calories it would change.
 */
export function swapsFor(line: PlanLine, foods: FoodItem[], avoided: Set<string>, limit = 12): Swap[] {
  const current = lineInfo(line, foods);
  if (!current) return [];
  const role = roleOf(current.food);
  return foods
    .filter((f) => f.id !== current.food.id && !avoided.has(f.id) && roleOf(f) === role && !f.tags.includes('fried') && !f.tags.includes('nonveg'))
    .map((f) => {
      const keepCount = f.portions.some((p) => p.unit === current.unit);
      let next: PlanLine = keepCount ? { foodId: f.id, unit: current.unit, qty: line.qty } : lineFor(f, role === 'bread' ? line.qty : 1);
      // Breads are swapped by what fills the plate, not by count: one bhakri stands in for two chapati.
      if (role === 'bread') {
        const one = lineInfo({ ...next, qty: 1 }, foods);
        if (one && one.kcal > 0) next = { ...next, qty: Math.min(3, Math.max(1, Math.round(current.kcal / one.kcal))) };
      }
      const info = lineInfo(next, foods);
      return info ? { line: next, kcal: info.kcal, diff: info.kcal - current.kcal } : null;
    })
    .filter((s): s is Swap => !!s)
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
    .slice(0, limit);
}

/** A dish that is the bhaji of its meal: a bhaji, or an usal of any kind (vatana, matki, moong, chavli). */
export function isBhajiFood(f: FoodItem): boolean {
  return roleOf(f) === 'bhaji' || f.tags.includes('usal');
}

/** Foods that can stand in for each other: the same kind, and any usal for any usal (matki for vatana), whatever its category. */
function sameKind(a: FoodItem, b: FoodItem): boolean {
  return roleOf(a) === roleOf(b) || (a.tags.includes('usal') && b.tags.includes('usal'));
}

/** The nearest kind: an usal for an usal, otherwise the same role; matki usal comes before bhindi for vatana usal. */
function nearestKind(f: FoodItem, current: FoodItem): boolean {
  return current.tags.includes('usal') ? f.tags.includes('usal') : roleOf(f) === roleOf(current);
}

export type KcalSwap = Swap & { /** Ticked as at home on the shopping list (core/pantry.ts). */ home: boolean };

/** Measures counted whole: half a chapati or a quarter of an apple is not how a plate is planned. */
const WHOLE_UNITS = ['piece', 'medium', 'small', 'large', 'slice'];

/**
 * What can take a line's place at about the same calories: the same kind of
 * food (any usal for any usal), its amount set so the calories come out close
 * (1¼ katori of matki usal for a katori of vatana usal). Quarters of a katori
 * or vati and whole pieces, never under half or over two and a half measures
 * (one to four pieces), so a light bhaji is not planned by the bowlful; where
 * the limit holds an amount back, the difference shows. Foods at home first,
 * then the nearest kind (another usal for an usal), then the closest in
 * calories.
 */
export function sameKcalSwaps(line: PlanLine, foods: FoodItem[], avoided: Set<string>, home: Set<string>, limit = 12): KcalSwap[] {
  const current = lineInfo(line, foods);
  if (!current || current.kcal <= 0) return [];
  return foods
    .filter((f) => f.id !== current.food.id && !avoided.has(f.id) && sameKind(f, current.food) && !f.tags.includes('fried') && !f.tags.includes('nonveg'))
    .map((f): (KcalSwap & { near: boolean }) | null => {
      const unit = f.portions.some((p) => p.unit === current.unit) ? current.unit : lineFor(f).unit;
      const one = lineInfo({ foodId: f.id, unit, qty: 1 }, foods);
      if (!one || one.kcal <= 0) return null;
      const whole = WHOLE_UNITS.includes(one.unit);
      const step = whole ? 1 : 0.25;
      const [min, max] = whole ? [1, 4] : [0.5, 2.5];
      const qty = Math.min(max, Math.max(min, Math.round(current.kcal / one.kcal / step) * step));
      const next: PlanLine = { foodId: f.id, unit: one.unit, qty };
      const info = lineInfo(next, foods);
      return info ? { line: next, kcal: info.kcal, diff: info.kcal - current.kcal, home: home.has(f.id), near: nearestKind(f, current.food) } : null;
    })
    .filter((s): s is KcalSwap & { near: boolean } => !!s)
    .sort((a, b) => Number(b.home) - Number(a.home) || Number(b.near) - Number(a.near) || Math.abs(a.diff) - Math.abs(b.diff))
    .slice(0, limit)
    .map(({ near: _near, ...s }) => s);
}

const has = (foods: FoodItem[], id: string) => foods.some((f) => f.id === id);
/**
 * The `i`th of `ids` the database has, turning round the list; one the person
 * avoids gives way to the next allowed one after it, so a day whose own pick is
 * allowed picks the same as with nothing avoided. Null when none is allowed.
 */
const pick = (foods: FoodItem[], ids: string[], i: number, avoided?: Set<string>) => {
  const ok = ids.filter((id) => has(foods, id));
  for (let k = 0; k < ok.length; k++) {
    const id = ok[(i + k) % ok.length];
    if (!avoided?.has(id)) return id;
  }
  return null;
};

const BREAKFASTS = ['poha', 'upma', 'thalipeeth', 'moong-dal-chilla', 'idli', 'ghavan', 'dalia'];
const LUNCH_DALS = ['moong-dal', 'varan', 'masoor-dal', 'amti', 'moong-dal', 'kadhi', 'masoor-dal'];
const DINNER_DALS = ['matki-usal', 'moong-usal', 'pithla', 'varan', 'chavli-usal', 'moong-dal', 'akha-masoor-usal'];
const DINNER_BREADS = ['jowar-bhakri', 'chapati', 'jowar-bhakri', 'phulka', 'bajra-bhakri', 'chapati', 'ragi-roti'];
const SPARE_BHAJI = ['mixed-veg', 'methi-bhaji', 'palak-bhaji', 'dudhi-bhaji', 'cabbage-matar-bhaji', 'bhindi-bhaji', 'tondli-bhaji'];

function hasRole(lines: PlanLine[], foods: FoodItem[], role: Role): boolean {
  return lines.some((l) => {
    const f = foods.find((x) => x.id === l.foodId);
    return !!f && roleOf(f) === role;
  });
}

/**
 * One slot's lines on one weekday: the day's bhaji where the slot takes it,
 * the person's own fixed items, then the staples a plate is missing (bread,
 * dal, salad for lunch and dinner; the rotating dish for breakfast). A
 * snack is its fixed items only. Given the foods the person avoids
 * (`avoided`), none of them is ever a line: a fixed item or a staple they
 * avoid is left out, and a bhaji or a rotating dish gives way to the next
 * one allowed. Without it, the lines are as the old plan screen built them.
 */
export function slotPlanLines(routine: Routine, slot: RoutineSlot, d: number, foods: FoodItem[], avoided?: Set<string>): PlanLine[] {
  const lines: PlanLine[] = [];
  const allowed = (id: string) => has(foods, id) && !avoided?.has(id);
  const add = (id: string | null, line?: PlanLine) => {
    if (!id || !allowed(id) || lines.some((l) => l.foodId === id)) return;
    lines.push(line ?? lineFor(foods.find((f) => f.id === id)!));
  };
  if (slot.withBhaji && (slot.type === 'lunch' || slot.type === 'dinner')) {
    const bhaji = routine.week[d] ?? [];
    const i = slot.type === 'lunch' ? 0 : 1;
    const own = bhaji[i] && allowed(bhaji[i]) ? bhaji[i] : pick(foods, SPARE_BHAJI, d + (slot.type === 'lunch' ? 0 : 3), avoided);
    if (own) lines.push({ foodId: own, unit: routine.bhajiUnit || 'katori', qty: 1 });
  }
  for (const l of slot.options[0] ?? []) add(l.foodId, l);
  if (slot.type === 'breakfast') {
    if (!hasRole(lines, foods, 'breakfast')) add(pick(foods, BREAKFASTS, d, avoided));
  } else if (slot.type === 'lunch') {
    if (!hasRole(lines, foods, 'bread') && !hasRole(lines, foods, 'rice')) add('chapati', { foodId: 'chapati', unit: 'piece', qty: 2 });
    if (!hasRole(lines, foods, 'dal')) add(pick(foods, LUNCH_DALS, d, avoided));
    if (!hasRole(lines, foods, 'salad')) add('kakdi-koshimbir', { foodId: 'kakdi-koshimbir', unit: 'vati', qty: 1 });
  } else if (slot.type === 'dinner') {
    if (!hasRole(lines, foods, 'bread') && !hasRole(lines, foods, 'rice')) {
      const b = pick(foods, DINNER_BREADS, d, avoided);
      if (b) add(b, lineFor(foods.find((f) => f.id === b)!, b.includes('bhakri') || b === 'ragi-roti' ? 1 : 2));
    }
    if (!hasRole(lines, foods, 'dal')) add(pick(foods, DINNER_DALS, d, avoided));
    if (!hasRole(lines, foods, 'salad')) add('green-salad', { foodId: 'green-salad', unit: 'katori', qty: 1 });
  }
  return lines;
}

/**
 * One weekday from the pattern: a meal per slot, in time order, with that weekday's lines. Empty meals stay, so a slot can be filled later.
 * Given the foods the person avoids, none of them is planned (`slotPlanLines`).
 */
export function planDayFor(routine: Routine, weekday: number, foods: FoodItem[], avoided?: Set<string>): PlanDay {
  return { meals: pattern(routine).map((p) => ({ id: p.id, type: p.type, time: slotTime(p.slot), lines: slotPlanLines(routine, p.slot, weekday, foods, avoided) })) };
}

/**
 * The week from the pattern: one meal per slot, every day, in time order. What
 * the old plan screen built and saved; nothing in the app builds a week any
 * more, but the tests of the upgrade from that saved week build it this way.
 */
export function buildWeekPlan(routine: Routine, foods: FoodItem[]): WeekPlan {
  const days: PlanDay[] = [];
  for (let d = 0; d < 7; d++) days.push(planDayFor(routine, d, foods));
  return { days };
}

function toMin(hhmm: string | undefined): number {
  // An older plan meal may have no time; it counts as midnight rather than throwing.
  const [h, m] = (hhmm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Reshapes a saved plan to the current slots. A meal whose id matches a slot
 * keeps its lines and takes the slot's type and time; one with no matching
 * id lands on the still-free slot of its type nearest its own time (this is
 * how plans saved under the old seven names come across); anything left
 * over is dropped; a slot with no meal gets a built one when foods are
 * given, an empty one otherwise.
 */
export function alignWeekPlan(plan: WeekPlan, routine: Routine, foods?: FoodItem[]): WeekPlan {
  return { days: plan.days.map((day, d) => alignDay(day, routine, d, foods)) };
}

/** One day reshaped to the current slots, the way alignWeekPlan reshapes each; `weekday` picks the lines a newly added slot gets, none of them a food the routine avoids. */
export function alignDay(day: PlanDay, routine: Routine, weekday: number, foods?: FoodItem[]): PlanDay {
  const slots = pattern(routine);
  const meals: PlanMeal[] = [];
  const taken = (id: string) => meals.some((m) => m.id === id);
  const usedOld = new Set<string>();
  for (const p of slots) {
    const m = day.meals.find((x) => x.id === p.id);
    if (m) {
      usedOld.add(m.id);
      meals.push({ ...m, type: p.type, time: slotTime(p.slot) });
    }
  }
  for (const m of day.meals) {
    if (usedOld.has(m.id)) continue;
    const free = slots.filter((p) => p.type === m.type && !taken(p.id));
    if (free.length === 0) continue;
    const best = free.reduce((a, b) => (Math.abs(b.minutes - toMin(m.time)) < Math.abs(a.minutes - toMin(m.time)) ? b : a));
    usedOld.add(m.id);
    meals.push({ ...m, id: best.id, type: best.type, time: slotTime(best.slot) });
  }
  for (const p of slots) {
    if (taken(p.id)) continue;
    meals.push({ id: p.id, type: p.type, time: slotTime(p.slot), lines: foods ? slotPlanLines(routine, p.slot, weekday, foods, avoidedFoodIds(routine)) : [] });
  }
  const order = new Map(slots.map((p, i) => [p.id, i]));
  meals.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { meals };
}

type Step = { key: string; params: Record<string, string | number>; apply: (d: PlanDay) => PlanDay | null };

/** Which meal of a day a step means: the first of a type, the last, or the last snack before dinner. */
type Where = { type: MealType; which?: 'first' | 'last' | 'beforeDinner' };
const BREAKFAST: Where = { type: 'breakfast' };
const LUNCH: Where = { type: 'lunch' };
const DINNER: Where = { type: 'dinner' };
const MID: Where = { type: 'snack' };
const EVENING: Where = { type: 'snack', which: 'beforeDinner' };

function findMeal(day: PlanDay, w: Where): PlanMeal | undefined {
  const list = day.meals.filter((m) => m.type === w.type);
  if (w.which === 'last') return list[list.length - 1];
  if (w.which === 'beforeDinner') {
    const dinner = day.meals.find((m) => m.type === 'dinner');
    const before = dinner ? list.filter((m) => m.time < dinner.time) : list;
    return before[before.length - 1] ?? list[list.length - 1];
  }
  return list[0];
}

function editMeal(day: PlanDay, w: Where, fn: (m: PlanMeal) => PlanMeal | null): PlanDay | null {
  const m = findMeal(day, w);
  if (!m) return null;
  const next = fn(m);
  return next ? { meals: day.meals.map((x) => (x.id === m.id ? next : x)) } : null;
}

/** Changes the count of the meal's first line of a role; a line whose food is in `skip` is passed over, so more is never added of a food the person avoids. */
function bumpRole(day: PlanDay, foods: FoodItem[], w: Where, role: Role, by: number, min: number, max: number, skip?: Set<string>): PlanDay | null {
  return editMeal(day, w, (m) => {
    const i = m.lines.findIndex((l) => {
      const f = foods.find((x) => x.id === l.foodId);
      return f && roleOf(f) === role && !skip?.has(f.id);
    });
    if (i < 0) return null;
    const q = m.lines[i].qty + by;
    if (q < min || q > max) return null;
    return { ...m, lines: m.lines.map((l, j) => (j === i ? { ...l, qty: q } : l)) };
  });
}

function addTo(day: PlanDay, foods: FoodItem[], w: Where, foodId: string, unit?: string): PlanDay | null {
  const food = foods.find((f) => f.id === foodId);
  if (!food) return null;
  return editMeal(day, w, (m) => (m.lines.some((l) => l.foodId === foodId) ? null : { ...m, lines: [...m.lines, unit ? { foodId, unit, qty: 1 } : lineFor(food, 1)] }));
}

/** Puts a staple back on a plate that has none of its kind: a roti where there is no bread, a dal where there is no dal. */
function addIfMissing(day: PlanDay, foods: FoodItem[], w: Where, role: Role, line: PlanLine): PlanDay | null {
  if (!has(foods, line.foodId)) return null;
  return editMeal(day, w, (m) => (hasRole(m.lines, foods, role) ? null : { ...m, lines: [...m.lines, line] }));
}

/** Takes a food off whichever meal of that type holds it. */
function dropFrom(day: PlanDay, type: MealType, foodId: string): PlanDay | null {
  const m = day.meals.find((x) => x.type === type && x.lines.some((l) => l.foodId === foodId));
  if (!m) return null;
  return { meals: day.meals.map((x) => (x.id === m.id ? { ...x, lines: x.lines.filter((l) => l.foodId !== foodId) } : x)) };
}

export type Balanced = { day: PlanDay; changes: { key: string; params: Record<string, string | number> }[] };

/**
 * Nudges a day toward the target, one kitchen-sized step at a time: another
 * chapati or bhakri, a katori of curd, a fruit, a handful of chana; or the
 * other way, one roti fewer, rice off, bhel off. Protein-first when adding,
 * and never more of a food the person avoids, not even one already on the
 * plate. Stops inside ±5% or when nothing sensible is left to change, and never
 * short of the safe minimum while a step can still lift it there. Each change
 * names the meal by its type, which every screen can translate.
 */
export function balanceDay(day: PlanDay, foods: FoodItem[], target: number, avoided: Set<string>, floor = 0): Balanced {
  const ok = (id: string) => has(foods, id) && !avoided.has(id);
  // No step up adds a food the person avoids or makes a line of one bigger; a step down may still take it away.
  const ups: Step[] = [
    // A plate first gets its staples back, then extras.
    { key: 'bal_add_bread', params: { meal: 'lunch' }, apply: (d) => (ok('chapati') ? addIfMissing(d, foods, LUNCH, 'bread', { foodId: 'chapati', unit: 'piece', qty: 2 }) : null) },
    { key: 'bal_add_bread', params: { meal: 'dinner' }, apply: (d) => (ok('jowar-bhakri') ? addIfMissing(d, foods, DINNER, 'bread', { foodId: 'jowar-bhakri', unit: 'piece', qty: 1 }) : null) },
    { key: 'bal_add_dal', params: { meal: 'lunch' }, apply: (d) => (ok('moong-dal') ? addIfMissing(d, foods, LUNCH, 'dal', { foodId: 'moong-dal', unit: 'katori', qty: 1 }) : null) },
    { key: 'bal_add_dal', params: { meal: 'dinner' }, apply: (d) => (ok('varan') ? addIfMissing(d, foods, DINNER, 'dal', lineFor(foods.find((f) => f.id === 'varan')!)) : null) },
    { key: 'bal_add_curd', params: { meal: 'lunch' }, apply: (d) => (ok('curd') ? addTo(d, foods, LUNCH, 'curd') : null) },
    { key: 'bal_more_bread', params: { meal: 'dinner' }, apply: (d) => bumpRole(d, foods, DINNER, 'bread', 1, 1, 3, avoided) },
    { key: 'bal_more_bread', params: { meal: 'lunch' }, apply: (d) => bumpRole(d, foods, LUNCH, 'bread', 1, 1, 3, avoided) },
    { key: 'bal_add_sprouts', params: { meal: 'snack' }, apply: (d) => (ok('sprouts-boiled') ? addTo(d, foods, EVENING, 'sprouts-boiled') : null) },
    { key: 'bal_add_fruit', params: { meal: 'snack' }, apply: (d) => (ok('banana') ? addTo(d, foods, EVENING, 'banana') : ok('apple') ? addTo(d, foods, EVENING, 'apple') : null) },
    { key: 'bal_add_rice', params: { meal: 'lunch' }, apply: (d) => (ok('steamed-rice') ? addTo(d, foods, LUNCH, 'steamed-rice', 'katori') : null) },
    { key: 'bal_add_chana', params: { meal: 'snack' }, apply: (d) => (ok('roasted-chana') ? addTo(d, foods, MID, 'roasted-chana') : null) },
    { key: 'bal_more_dal', params: { meal: 'dinner' }, apply: (d) => bumpRole(d, foods, DINNER, 'dal', 0.5, 0.5, 1.5, avoided) },
  ];
  const downs: Step[] = [
    { key: 'bal_drop_rice', params: { meal: 'lunch' }, apply: (d) => dropFrom(d, 'lunch', 'steamed-rice') },
    { key: 'bal_less_bread', params: { meal: 'dinner' }, apply: (d) => bumpRole(d, foods, DINNER, 'bread', -1, 1, 3) },
    { key: 'bal_less_bread', params: { meal: 'lunch' }, apply: (d) => bumpRole(d, foods, LUNCH, 'bread', -1, 1, 3) },
    { key: 'bal_drop_bhel', params: { meal: 'snack' }, apply: (d) => dropFrom(d, 'snack', 'murmura-bhel') },
    { key: 'bal_less_breakfast', params: { meal: 'breakfast' }, apply: (d) => bumpRole(d, foods, BREAKFAST, 'breakfast', -0.5, 0.5, 2) },
  ];
  // The band to land in: within 5% of the target, and never under the safe minimum.
  const lo = Math.max(target * 0.95, floor);
  const hi = Math.max(target * 1.05, lo + 50);
  const off = (k: number) => (k < lo ? lo - k : k > hi ? k - hi : 0);
  // Short of the safe minimum is worse than any overshoot, so it is judged first.
  const short = (k: number) => Math.max(floor - k, 0);
  const better = (a: number, b: number) => short(a) < short(b) || (short(a) === short(b) && off(a) < off(b));
  let cur = day;
  const changes: Balanced['changes'] = [];
  for (let guard = 0; guard < 14; guard++) {
    const kcal = dayTotals(cur, foods).kcal;
    if (off(kcal) === 0) break;
    const list = kcal < lo ? ups : downs;
    let moved = false;
    for (const s of list) {
      const next = s.apply(cur);
      if (!next) continue;
      const after = dayTotals(next, foods).kcal;
      // Only a step that gets closer counts: an add that overshoots the band by more than it fixed is skipped, unless it
      // lifts the day toward the safe minimum, and no step takes the day under it.
      if (better(after, kcal)) {
        cur = next;
        changes.push({ key: s.key, params: s.params });
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return { day: cur, changes };
}
