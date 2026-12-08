/// <reference types="node" />
// The route-file checks read src/app from disk, so this test (and only this one) uses Node's types.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeT } from '../../i18n';
import { addFloats, addSlot, barItems, extraItem, goalLine, hrefOf, meRows, routeAt, tabsOnly, viewedDate } from '../bar';
import { firstName } from '../todayLayout';
import { TAB_IDS, DEFAULT_TABS } from '../tabs';

/** The screens expo-router can open: the files under src/app and under src/app/(tabs), by name without the extension. */
function screens(dir: string): string[] {
  return readdirSync(fileURLToPath(new URL(dir, import.meta.url)))
    .filter((f) => f.endsWith('.tsx') && !f.startsWith('_') && !f.startsWith('+'))
    .map((f) => f.replace(/\.tsx$/, ''));
}
const TAB_SCREENS = screens('../../app/(tabs)/');
const STACK_SCREENS = screens('../../app/');

describe('barItems', () => {
  it('puts ➕ in the middle: Today · ➕ · Progress · Me by default', () => {
    expect(barItems(['progress']).map((i) => i.key)).toEqual(['today', 'add', 'progress', 'me']);
    expect(barItems([]).map((i) => i.key)).toEqual(['today', 'add', 'me']);
    expect(barItems(['progress', 'coach']).map((i) => i.key)).toEqual(['today', 'progress', 'add', 'coach', 'me']);
  });

  it('sends Sleep and Diet plan to their tab routes; ➕ is a button with no route', () => {
    expect(barItems(['sleep', 'plan']).map((i) => i.route)).toEqual(['index', 'sleep-tab', null, 'plan-tab', 'me']);
  });

  it('offers Abhyas as a tab with the book icon and its name', () => {
    expect(barItems(['progress', 'abhyas']).map((i) => i.key)).toEqual(['today', 'progress', 'add', 'abhyas', 'me']);
    expect(extraItem('abhyas')).toEqual({ key: 'abhyas', route: 'abhyas', icon: 'book-outline', labelKey: 'abhyas' });
    expect(makeT('mr')(extraItem('abhyas').labelKey)).toBe('दिनक्रम');
  });

  it('the bar a new user starts with is three tabs, Today · Progress · Me, with ➕ floating above its middle as "Log"', () => {
    const items = barItems(DEFAULT_TABS);
    expect(items.map((i) => i.key)).toEqual(['today', 'add', 'progress', 'me']);
    expect(addFloats(items)).toBe(true);
    expect(tabsOnly(items).map((i) => i.key)).toEqual(['today', 'progress', 'me']);
  });

  it('a bad value from sync can never hide Today, ➕ or Me, nor show more than two extras', () => {
    expect(barItems('progress').map((i) => i.key)).toEqual(['today', 'add', 'progress', 'me']);
    expect(barItems(['me', 'today', 'body', 'coach', 'sleep']).map((i) => i.key)).toEqual(['today', 'body', 'add', 'coach', 'me']);
  });

  it('➕ sits over the empty slot in the middle of the tab list: its place and how many slots there are', () => {
    expect(addSlot(barItems(['progress']))).toEqual({ index: 1, count: 4 });
    expect(addSlot(barItems([]))).toEqual({ index: 1, count: 3 });
    expect(addSlot(barItems(['progress', 'coach']))).toEqual({ index: 2, count: 5 });
  });

  it('➕ floats only when no slot is in the middle: with one extra tab or three, never with none or two', () => {
    expect(addFloats(barItems(['progress']))).toBe(true);
    expect(addFloats(barItems(['progress', 'abhyas']))).toBe(false);
    expect(addFloats(barItems([]))).toBe(false);
  });

  it('tabsOnly keeps every tab in its order and drops ➕ alone', () => {
    for (const tabs of [[], ['progress'], ['progress', 'abhyas']]) {
      const items = barItems(tabs);
      expect(tabsOnly(items)).toEqual(items.filter((i) => i.key !== 'add'));
      expect(tabsOnly(items)).toHaveLength(items.length - 1);
    }
  });

  it('gives each extra tab its item for Customize, the same the bar shows', () => {
    for (const id of TAB_IDS) expect(barItems([id])).toContainEqual(extraItem(id));
    expect(extraItem('sleep')).toMatchObject({ key: 'sleep', route: 'sleep-tab', labelKey: 'sleep_title' });
  });

  it('every tab the bar can show has its screen file under src/app/(tabs)', () => {
    expect(TAB_SCREENS).toContain('index');
    for (const id of TAB_IDS) {
      for (const item of barItems([id])) {
        if (item.route !== null) expect(TAB_SCREENS).toContain(item.route);
      }
    }
  });
});

describe('the addresses of the tabs', () => {
  it('Today is the root address, every other tab its own name', () => {
    expect(hrefOf('index')).toBe('/');
    expect(hrefOf('progress')).toBe('/progress');
    expect(routeAt('/')).toBe('index');
    expect(routeAt('/sleep-tab')).toBe('sleep-tab');
  });
});

describe('viewedDate: the day ➕ adds to', () => {
  it('is the date Today shows while Today is in front', () => {
    expect(viewedDate({ name: 'index', params: { date: '2026-10-25' } })).toBe('2026-10-25');
  });

  it('is undefined while Today shows today, or holds something that is not a date', () => {
    expect(viewedDate({ name: 'index' })).toBeUndefined();
    expect(viewedDate({ name: 'index', params: {} })).toBeUndefined();
    expect(viewedDate({ name: 'index', params: { date: 'yesterday' } })).toBeUndefined();
  });

  it('is undefined while another tab is in front, even one that carries a ?date=', () => {
    expect(viewedDate({ name: 'progress', params: { date: '2026-10-25' } })).toBeUndefined();
    expect(viewedDate({ name: 'me' })).toBeUndefined();
    expect(viewedDate(undefined)).toBeUndefined();
  });
});

describe('meRows', () => {
  it('is a short list in a plain order, with Progress second while it is not a tab', () => {
    expect(meRows(['progress']).map((r) => r.key)).toEqual(['plan', 'abhyas', 'body', 'coach', 'saved', 'chapter', 'settings']);
    expect(meRows([]).map((r) => r.key)).toEqual(['plan', 'progress', 'abhyas', 'body', 'coach', 'saved', 'chapter', 'settings']);
  });

  it('has an Abhyas row to the Abhyas page, whether or not Abhyas is on the bar', () => {
    for (const tabs of [[], ['abhyas'], ['progress', 'abhyas']]) {
      expect(meRows(tabs).find((r) => r.key === 'abhyas')).toEqual({ key: 'abhyas', icon: 'book-outline', labelKey: 'abhyas', subKey: 'me_abhyas_sub', href: '/abhyas' });
    }
  });

  it('leaves Customize, the guide, the grocery list and the recipes to the pages they live in', () => {
    const keys = meRows([]).map((r) => r.key);
    for (const gone of ['customize', 'guide', 'grocery', 'recipes']) expect(keys).not.toContain(gone);
    // The plan row opens the Food page, where the recipes and the grocery list are.
    expect(meRows([]).find((r) => r.key === 'plan')).toMatchObject({ labelKey: 'me_plan', subKey: 'me_plan_sub', href: '/food?s=plan' });
  });

  it('every row but Saved meals says in a line what is inside, in all three languages', () => {
    for (const lang of ['en', 'mr', 'hi'] as const) {
      const t = makeT(lang);
      for (const r of meRows([])) {
        if (r.key === 'saved' || r.key === 'progress') continue;
        expect(r.subKey).toBeTruthy();
        expect(t(r.subKey!)).not.toBe(r.subKey);
      }
    }
  });

  it('every row goes somewhere: a page, or a sheet', () => {
    for (const r of meRows([])) expect(Boolean(r.href) !== Boolean(r.sheet)).toBe(true);
  });

  it('has a "Start a new chapter" row that opens its sheet on Me, never a page', () => {
    expect(meRows([]).find((r) => r.key === 'chapter')).toEqual({ key: 'chapter', icon: 'flag-outline', labelKey: 'me_chapter', subKey: 'me_chapter_sub', sheet: 'chapter' });
  });

  it('Saved meals opens its sheet on Me', () => {
    expect(meRows([]).find((r) => r.key === 'saved')).toMatchObject({ sheet: 'savedMeals' });
  });

  it('every page a row opens has its screen file', () => {
    for (const r of meRows([])) {
      if (!r.href) continue;
      const name = r.href.slice(1).split('?')[0];
      expect([...TAB_SCREENS, ...STACK_SCREENS]).toContain(name);
    }
  });
});

describe("Me's header", () => {
  it('greets by the first word of the name, whatever the spacing, and falls back when there is no name', () => {
    expect(firstName('Varad Shinde')).toBe('Varad');
    expect(firstName('  वरद   शिंदे ')).toBe('वरद');
    expect(firstName('Varad')).toBe('Varad');
    expect(firstName('')).toBeNull();
    expect(firstName('   ')).toBeNull();
  });

  it('says the goal and the weekly pace in each language, without a needless ".0", the pace to its quarter kilo', () => {
    const profile = { goalWeightKg: 80, rateKgPerWeek: 0.5 };
    expect(goalLine(profile, null, makeT('en'))).toBe('Goal 80 kg · 0.5 a week');
    expect(goalLine(profile, null, makeT('mr'))).toBe('लक्ष्य 80 किलो · आठवड्याला 0.5');
    expect(goalLine(profile, null, makeT('hi'))).toBe('लक्ष्य 80 किलो · हफ़्ते में 0.5');
    expect(goalLine({ goalWeightKg: 72.5, rateKgPerWeek: 1 }, null, makeT('en'))).toBe('Goal 72.5 kg · 1 a week');
    expect(goalLine({ goalWeightKg: 68.04, rateKgPerWeek: 0.25 }, null, makeT('en'))).toBe('Goal 68 kg · 0.25 a week');
    expect(goalLine({ goalWeightKg: 90, rateKgPerWeek: 0.75 }, null, makeT('mr'))).toBe('लक्ष्य 90 किलो · आठवड्याला 0.75');
  });

  it('says the goal alone while the targets hold the weight, since there is no weekly pace then', () => {
    const profile = { goalWeightKg: 80, rateKgPerWeek: 0.5 };
    for (const hold of ['at_goal', 'underweight', 'age'] as const) expect(goalLine(profile, hold, makeT('en')), hold).toBe('Goal 80 kg');
    expect(goalLine(profile, 'at_goal', makeT('mr'))).toBe('लक्ष्य 80 किलो');
    expect(goalLine({ goalWeightKg: 72.5, rateKgPerWeek: 1 }, 'underweight', makeT('hi'))).toBe('लक्ष्य 72.5 किलो');
  });
});
