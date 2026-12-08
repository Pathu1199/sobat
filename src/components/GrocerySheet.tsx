import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { foodName } from '../core/foods';
import { groceryDates, groceryHalfLabel, groceryList, type GroceryLine } from '../core/grocery';
import { weekdayOf } from '../core/routine';
import type { ISODate } from '../core/types';
import type { WeekPlan } from '../core/weekPlan';
import { fill, makeT } from '../i18n';
import { useApp } from '../store/AppProvider';
import { Micro, Pill, Row, Small } from '../ui/components';
import { Sheet } from '../ui/Sheet';
import { C, F, lh, S } from '../ui/theme';
import { FoodThumb } from './FoodDetailSheet';

/**
 * A week's plan as a shopping list: what is not at home first, grouped like
 * the market with buying amounts, then what is. A tick says a food is at
 * home, bought or already there, and it stays: the same food is not asked for
 * again next week, except fresh food (a bhaji, fruit), which counts as at home
 * for a week (core/pantry.ts). The foods offered in a planned food's place put
 * what is ticked here first. It is the week shown (`monday`, the plan
 * screen's week; this week on Me).
 */
export function GrocerySheet({ open, onClose, plan, monday }: { open: boolean; onClose: () => void; plan: WeekPlan; monday: ISODate }) {
  const app = useApp();
  const { state, foods, today } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const [picked, setPicked] = useState<'week' | 'half'>('week');
  // Half a week, for someone who shops twice: four dates of the week shown from the later of today and its Monday. A week
  // already past has none, so it offers the whole week only.
  const half = useMemo(() => groceryDates(monday, today, 'half'), [monday, today]);
  const scope = half.length > 0 ? picked : 'week';
  const dayIdxs = useMemo(() => groceryDates(monday, today, scope).map(weekdayOf), [monday, today, scope]);
  const groups = useMemo(() => groceryList(plan, foods, dayIdxs), [plan, foods, dayIdxs]);
  const halfLabel = groceryHalfLabel(half, today, t);
  const home = app.home;
  const toBuy = groups.map((g) => ({ key: g.key, lines: g.lines.filter((l) => !home.has(l.foodId)) })).filter((g) => g.lines.length > 0);
  const atHome = groups.flatMap((g) => g.lines.filter((l) => home.has(l.foodId)));
  const left = toBuy.reduce((n, g) => n + g.lines.length, 0);
  const total = left + atHome.length;

  return (
    <Sheet open={open} title={t('grocery_title')} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 6 }}>
            <Pill label={t('grocery_week')} active={scope === 'week'} onPress={() => setPicked('week')} />
            {half.length > 0 ? <Pill label={halfLabel} active={scope === 'half'} onPress={() => setPicked('half')} /> : null}
          </Row>
          {total > 0 ? <Micro color={left === 0 ? C.green : C.textDim}>{left === 0 ? t('grocery_all_home') : fill(t('grocery_left'), { n: left })}</Micro> : null}
        </Row>
        <Small color={C.textFaint}>{t('grocery_note')}</Small>
        <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
          {toBuy.map((g) => (
            <View key={g.key} style={{ gap: 4 }}>
              <Micro>{t(`cat_${g.key}`)}</Micro>
              {g.lines.map((l) => (
                <GroceryRow key={l.foodId} line={l} on={false} onPress={() => app.togglePantry(l.foodId)} />
              ))}
            </View>
          ))}
          {total > 0 && left === 0 ? <Small color={C.green}>{t('grocery_all_home_note')}</Small> : null}
          {atHome.length > 0 ? (
            <View style={{ gap: 4 }}>
              <Micro>{fill(t('grocery_at_home_n'), { n: atHome.length })}</Micro>
              {atHome.map((l) => (
                <GroceryRow key={l.foodId} line={l} on onPress={() => app.togglePantry(l.foodId)} />
              ))}
            </View>
          ) : null}
          {total === 0 ? <Small color={C.textFaint}>{t('grocery_empty')}</Small> : null}
        </ScrollView>
        <View style={{ height: S.hairline }} />
      </View>
    </Sheet>
  );
}

/** One food: a box ticked when it is at home, its picture, name, how often the week has it and how much to buy. */
function GroceryRow({ line: l, on, onPress }: { line: GroceryLine; on: boolean; onPress: () => void }) {
  const { state } = useApp();
  const lang = state.profile.lang;
  const t = makeT(lang);
  const amount = l.unit === 'piece' ? `${l.amount} ${t('unit_piece')}` : `${l.amount} ${l.unit}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      aria-checked={on}
      accessibilityLabel={`${foodName(l.food, lang)}, ${amount}, ${t('grocery_at_home')}`}
      // A row at home has dimmer words, never faded: every word keeps 4.5:1 on the sheet.
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? C.accent : C.borderStrong, backgroundColor: on ? C.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Ionicons name="checkmark" size={16} color={C.onAccent} /> : null}
      </View>
      <FoodThumb food={l.food} lang={lang} size={34} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: on ? C.textDim : C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' }}>{foodName(l.food, lang)}</Text>
        <Text style={{ color: C.textFaint, fontSize: F.small, lineHeight: lh(F.small) }}>{fill(t('grocery_times'), { n: l.times })}</Text>
      </View>
      <Text style={{ color: on ? C.textDim : C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500', minWidth: 64, textAlign: 'right' }}>{amount}</Text>
    </Pressable>
  );
}
