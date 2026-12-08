/**
 * What is at home: the foods the person has ticked as "at home" on the
 * shopping list. One record per food, kept until it is unticked, so the list
 * shows only what is left to buy and the foods offered in a planned food's
 * place put what is at home first. A record carries when it was ticked, so a
 * food ticked on the phone and another on the PC both stay (sync merges the
 * list record by record), and one unticked on either side goes on both.
 * Pure.
 */
import { addDays, daysBetween, localDate, mondayOf, toISODate, weekDates } from './date';
import { weekdayOf } from './routine';
import type { FoodItem, ISODate } from './types';
import { isBhajiFood, type PlanMeal } from './weekPlan';

export type PantryItem = { id: string; at: string };

/** A record the store keeps: a food id and an ISO time. Anything else, from a damaged file, is dropped on load. */
export function isPantryItem(r: unknown): r is PantryItem {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as { id?: unknown; at?: unknown };
  return typeof o.id === 'string' && o.id.length > 0 && typeof o.at === 'string';
}

/**
 * Fresh food (a bhaji and its vegetable, fruit) is used up within the week,
 * so it counts as at home for a week from its tick: next Sunday's list asks
 * for it again without the person having to untick it. Grain, dal, matki and
 * the rest stay at home until unticked.
 */
const FRESH = new Set(['veg', 'vegetable', 'fruit']);
export const FRESH_DAYS = 7;

/** Counted in calendar days, so what a screen shows and what a tap does agree all day long. */
function stillHome(p: PantryItem, food: FoodItem | undefined, today: ISODate): boolean {
  if (!food || !FRESH.has(food.category)) return true;
  return daysBetween(localDate(p.at), today) < FRESH_DAYS;
}

/** The food ids at home on `today`, for looking up. */
export function homeSet(pantry: readonly PantryItem[] | null | undefined, foods: readonly FoodItem[], today: ISODate): Set<string> {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const out = new Set<string>();
  for (const p of pantry ?? []) if (stillHome(p, byId.get(p.id), today)) out.add(p.id);
  return out;
}

/**
 * At home if it was not, not if it was. A fresh food whose week is over is
 * not at home, so a tap ticks it again with today's time; records that have
 * lapsed are dropped on the way.
 */
export function togglePantry(pantry: readonly PantryItem[], foodId: string, foods: readonly FoodItem[], now: Date): PantryItem[] {
  const home = homeSet(pantry, foods, toISODate(now));
  const kept = pantry.filter((p) => p.id !== foodId && home.has(p.id));
  return home.has(foodId) ? kept : [...kept, { id: foodId, at: now.toISOString() }];
}

/** Lunch or dinner, with its bhaji: the first line that is a bhaji or an usal, or none (`idx` and `foodId` null). */
export type BhajiSlot = { mealId: string; type: PlanMeal['type']; idx: number | null; foodId: string | null };

/**
 * A day's bhaji, meal by meal: what "tomorrow's bhaji" means on Today and on
 * the Sunday list. A lunch or dinner with no bhaji is listed too, empty, so
 * one can be added there.
 */
export function bhajiSlots(day: { meals: PlanMeal[] }, foods: readonly FoodItem[]): BhajiSlot[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const out: BhajiSlot[] = [];
  for (const m of day.meals) {
    if (m.type !== 'lunch' && m.type !== 'dinner') continue;
    const idx = m.lines.findIndex((l) => {
      const f = byId.get(l.foodId);
      return !!f && isBhajiFood(f);
    });
    out.push({ mealId: m.id, type: m.type, idx: idx >= 0 ? idx : null, foodId: idx >= 0 ? m.lines[idx].foodId : null });
  }
  return out;
}

/** The bhaji of these days that is not at home, each food once, in the order the days come. */
export function toBring(days: readonly { meals: PlanMeal[] }[], foods: readonly FoodItem[], home: Set<string>): string[] {
  const out: string[] = [];
  for (const d of days) for (const b of bhajiSlots(d, foods)) if (b.foodId && !home.has(b.foodId) && !out.includes(b.foodId)) out.push(b.foodId);
  return out;
}

/**
 * Bhaji to put in a meal that has none: every bhaji and usal the person
 * eats (not avoided, not fried, not meat), what is at home first, then by
 * name in their language.
 */
export function bhajiChoices(foods: readonly FoodItem[], avoided: Set<string>, home: Set<string>, nameOf: (f: FoodItem) => string): FoodItem[] {
  return foods
    .filter((f) => isBhajiFood(f) && !avoided.has(f.id) && !f.tags.includes('fried') && !f.tags.includes('nonveg') && f.category !== 'nonveg')
    .sort((a, b) => Number(home.has(b.id)) - Number(home.has(a.id)) || nameOf(a).localeCompare(nameOf(b)));
}

/**
 * The Sunday list (next week's bhaji and what to buy) is asked once a week:
 * on a Sunday, until the person says it is done. Any day, the same can be
 * opened by hand from Today's tomorrow line and the plan.
 */
export function weekAheadShown(today: ISODate, dismissed: boolean): boolean {
  return weekdayOf(today) === 0 && !dismissed;
}

/** Next week, Monday to Sunday: what the Sunday list plans and shops for. */
export function nextWeekDates(today: ISODate): ISODate[] {
  return weekDates(addDays(mondayOf(today), 7));
}

/** The key the Sunday list is put away with, in the day's done actions. */
export const WEEK_AHEAD_DONE = 'week_ahead_done';
