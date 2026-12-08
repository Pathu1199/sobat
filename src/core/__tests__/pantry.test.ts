import { describe, expect, it } from 'vitest';
import foodsJson from '../../data/foods.json';
import { bhajiChoices, bhajiSlots, homeSet, isPantryItem, nextWeekDates, toBring, togglePantry, weekAheadShown, type PantryItem } from '../pantry';
import type { FoodItem } from '../types';
import type { PlanMeal } from '../weekPlan';

const foods = foodsJson as FoodItem[];
const at = (date: string) => new Date(`${date}T10:00:00`);
const meal = (id: string, type: PlanMeal['type'], ids: string[]): PlanMeal => ({ id, type, time: '13:00', lines: ids.map((foodId) => ({ foodId, unit: 'katori', qty: 1 })) });

describe('pantry', () => {
  it('keeps only well-formed records', () => {
    expect(isPantryItem({ id: 'matki-usal', at: '2026-12-08T10:00:00.000Z' })).toBe(true);
    expect(isPantryItem({ id: '', at: 'x' })).toBe(false);
    expect(isPantryItem({ id: 'matki-usal' })).toBe(false);
    expect(isPantryItem(null)).toBe(false);
  });

  it('ticks a food as at home and unticks it, leaving the others', () => {
    let p: PantryItem[] = [];
    p = togglePantry(p, 'matki-usal', foods, at('2026-12-08'));
    p = togglePantry(p, 'varan', foods, at('2026-12-08'));
    expect([...homeSet(p, foods, '2026-12-08')].sort()).toEqual(['matki-usal', 'varan']);
    p = togglePantry(p, 'matki-usal', foods, at('2026-12-09'));
    expect([...homeSet(p, foods, '2026-12-09')]).toEqual(['varan']);
  });

  it('counts a dal or matki as at home until unticked, a fresh bhaji for a week', () => {
    const p = [
      { id: 'matki-usal', at: at('2026-11-01').toISOString() },
      { id: 'vatana-usal', at: at('2026-12-01').toISOString() },
    ];
    expect(homeSet(p, foods, '2026-12-07').has('vatana-usal')).toBe(true);
    expect(homeSet(p, foods, '2026-12-08').has('vatana-usal')).toBe(false);
    expect(homeSet(p, foods, '2026-12-08').has('matki-usal')).toBe(true);
  });

  it('ticks a lapsed fresh food again with a tap, and drops lapsed records on the way', () => {
    const p = [
      { id: 'vatana-usal', at: at('2026-12-01').toISOString() },
      { id: 'bhindi-masala', at: at('2026-11-20').toISOString() },
    ];
    const next = togglePantry(p, 'vatana-usal', foods, at('2026-12-08'));
    expect(next).toEqual([{ id: 'vatana-usal', at: at('2026-12-08').toISOString() }]);
  });

  it("lists each lunch and dinner's bhaji, an usal counting as one, and a meal with none as empty", () => {
    const day = { meals: [meal('breakfast', 'breakfast', ['poha']), meal('lunch', 'lunch', ['chapati', 'matki-usal']), meal('dinner', 'dinner', ['varan', 'chapati'])] };
    expect(bhajiSlots(day, foods)).toEqual([
      { mealId: 'lunch', type: 'lunch', idx: 1, foodId: 'matki-usal' },
      { mealId: 'dinner', type: 'dinner', idx: null, foodId: null },
    ]);
  });

  it('brings only the bhaji not at home, each once', () => {
    const days = [
      { meals: [meal('lunch', 'lunch', ['chapati', 'vatana-usal']), meal('dinner', 'dinner', ['bhindi-masala'])] },
      { meals: [meal('lunch', 'lunch', ['vatana-usal']), meal('dinner', 'dinner', ['matki-usal'])] },
    ];
    expect(toBring(days, foods, new Set(['matki-usal']))).toEqual(['vatana-usal', 'bhindi-masala']);
  });

  it('offers bhaji to add with what is at home first, never one avoided or fried', () => {
    const list = bhajiChoices(foods, new Set(['bhindi-masala']), new Set(['vatana-usal']), (f) => f.name_en);
    expect(list[0].id).toBe('vatana-usal');
    expect(list.some((f) => f.id === 'matki-usal')).toBe(true);
    expect(list.some((f) => f.id === 'bhindi-masala')).toBe(false);
    expect(list.every((f) => !f.tags.includes('fried') && !f.tags.includes('nonveg'))).toBe(true);
  });

  it('asks about next week on a Sunday only, until answered', () => {
    expect(weekAheadShown('2026-12-06', false)).toBe(true);
    expect(weekAheadShown('2026-12-06', true)).toBe(false);
    expect(weekAheadShown('2026-12-07', false)).toBe(false);
  });

  it('plans next week Monday to Sunday', () => {
    expect(nextWeekDates('2026-12-06')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(nextWeekDates('2026-12-09')[0]).toBe('2026-12-14');
  });
});
