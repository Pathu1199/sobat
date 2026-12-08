import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatQty } from '../core/basket';
import { formatDayLabel, mondayOf } from '../core/date';
import { foodName, unitName } from '../core/foods';
import { weekPlanView } from '../core/menu';
import { bhajiChoices, bhajiSlots, toBring } from '../core/pantry';
import { avoidedFoodIds, slotLabel, type PlanLine } from '../core/routine';
import type { ISODate } from '../core/types';
import { lineFor, lineInfo } from '../core/weekPlan';
import { fill, makeT } from '../i18n';
import { useFeedback } from '../services/feedback';
import { useApp } from '../store/AppProvider';
import { Btn, Divider, Micro, Small } from '../ui/components';
import { Sheet } from '../ui/Sheet';
import { C, F, lh, S } from '../ui/theme';
import { FoodThumb } from './FoodDetailSheet';
import { GrocerySheet } from './GrocerySheet';
import { SwapOptions } from './SwapOptions';

type Pick = { date: ISODate; mealId: string; idx: number | null; foodId: string | null };

/**
 * The bhaji of some days, lunch and dinner, to look over and change: a tap on
 * one offers others at about its calories, what is at home first (the same
 * list as the plan's), and a meal with none can have one added. Under them,
 * what of it is not at home, to tick off as it comes home. Tomorrow's from
 * Today's line, any day; next week's from the Sunday card, with the week's
 * whole shopping list one tap away (`week`).
 */
export function BhajiSheet({ open, onClose, dates, title, week }: { open: boolean; onClose: () => void; dates: ISODate[]; title: string; week?: boolean }) {
  const app = useApp();
  const fb = useFeedback();
  const { state } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const foods = app.planFoods;
  const [pick, setPick] = useState<Pick | null>(null);
  const [grocery, setGrocery] = useState(false);
  const avoided = useMemo(() => avoidedFoodIds(state.routine), [state.routine]);
  // Read only while open: a closed sheet stays mounted under Today's menu.
  const days = open ? dates.map((d) => app.menuOn(d)) : [];
  const bring = toBring(days, foods, app.home);
  // "All of it is at home" only where there is some: days with no bhaji planned say nothing about bringing.
  const anyBhaji = days.some((d) => bhajiSlots(d, foods).some((b) => b.foodId));
  const strong = { color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' } as const;
  const small = { color: C.textDim, fontSize: F.small, lineHeight: lh(F.small) } as const;
  const mealName = (mealId: string, type: string) => {
    const s = state.routine.slots.find((x) => x.id === mealId);
    return (s && slotLabel(s, lang)) || t(type);
  };
  const close = () => {
    setPick(null);
    onClose();
  };
  const monday = dates.length > 0 ? mondayOf(dates[0]) : mondayOf(app.today);

  function put(p: Pick, next: PlanLine) {
    const day = app.menuOn(p.date);
    if (p.idx === null) app.addMenuFood(day, p.mealId, next);
    else app.editMenuLine(day, p.mealId, p.idx, next);
    setPick(null);
    fb.haptic('light');
  }

  const picked = pick ? foods.find((f) => f.id === pick.foodId) : undefined;
  const pickedLine = pick && pick.idx !== null ? app.menuOn(pick.date).meals.find((m) => m.id === pick.mealId)?.lines[pick.idx] : undefined;

  return (
    <>
      <Sheet open={open && !grocery} title={pick ? (picked ? fill(t('plan_swap_title'), { food: foodName(picked, lang) }) : t('bhaji_add_title')) : title} onClose={close}>
        {pick ? (
          <View style={{ gap: 6 }}>
            <Pressable onPress={() => setPick(null)} accessibilityRole="button" style={{ minHeight: S.touch, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
              <Ionicons name="chevron-back" size={18} color={C.accentText} />
              <Micro color={C.accentText}>{`${formatDayLabel(pick.date, lang)} · ${mealName(pick.mealId, app.menuOn(pick.date).meals.find((m) => m.id === pick.mealId)?.type ?? 'lunch')}`}</Micro>
            </Pressable>
            {pickedLine ? (
              <>
                <Small color={C.textFaint}>{t('swap_note')}</Small>
                <SwapOptions line={pickedLine} onPick={(next) => put(pick, next)} />
              </>
            ) : (
              bhajiChoices(app.foods, avoided, app.home, (f) => foodName(f, lang)).map((f) => {
                const line = lineFor(f);
                const info = lineInfo(line, foods, lang);
                if (!info) return null;
                const home = app.home.has(f.id);
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => put(pick, line)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
                    <FoodThumb food={f} lang={lang} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={strong}>
                        {foodName(f, lang)}
                      </Text>
                      <Text numberOfLines={1} style={small}>
                        {`${formatQty(line.qty)} ${unitName(info.unit, lang)} · ${info.grams} g`}
                        {home ? <Text style={{ color: C.green, fontWeight: '600' }}>{` · ${t('grocery_at_home')}`}</Text> : null}
                      </Text>
                    </View>
                    <Text style={[small, { color: C.text, fontWeight: '500' }]}>{info.kcal}</Text>
                  </Pressable>
                );
              })
            )}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {days.map((d) => {
              const slots = bhajiSlots(d, foods);
              return (
                <View key={d.date} style={{ gap: 2 }}>
                  <Micro>{formatDayLabel(d.date, lang)}</Micro>
                  {slots.length === 0 ? <Small color={C.textFaint}>{t('bhaji_no_meal')}</Small> : null}
                  {slots.map((b) => {
                    const f = b.foodId ? foods.find((x) => x.id === b.foodId) : undefined;
                    const home = !!f && app.home.has(f.id);
                    return (
                      <Pressable
                        key={b.mealId}
                        onPress={() => setPick({ date: d.date, mealId: b.mealId, idx: b.idx, foodId: b.foodId })}
                        accessibilityRole="button"
                        accessibilityHint={t(f ? 'bhaji_change_hint' : 'bhaji_add_hint')}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
                        {f ? <FoodThumb food={f} lang={lang} size={32} /> : <Ionicons name="add-circle-outline" size={28} color={C.accentText} style={{ width: 32, textAlign: 'center' }} />}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={f ? strong : [strong, { color: C.accentText }]}>
                            {f ? foodName(f, lang) : t('bhaji_add')}
                          </Text>
                          <Text numberOfLines={1} style={small}>
                            {mealName(b.mealId, b.type)}
                            {f ? <Text style={{ color: home ? C.green : C.amber, fontWeight: '600' }}>{` · ${t(home ? 'grocery_at_home' : 'grocery_to_buy')}`}</Text> : null}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
            {anyBhaji ? (
              <>
                <Divider />
                <Micro>{t('bhaji_bring_title')}</Micro>
                {bring.length === 0 ? <Small color={C.green}>{t('bhaji_bring_none')}</Small> : <Small color={C.textFaint}>{t('bhaji_bring_note')}</Small>}
              </>
            ) : null}
            {bring.map((id) => {
              const f = foods.find((x) => x.id === id);
              if (!f) return null;
              return (
                <Pressable
                  key={id}
                  onPress={() => app.togglePantry(id)}
                  accessibilityRole="checkbox"
                  aria-checked={false}
                  accessibilityLabel={`${foodName(f, lang)}, ${t('grocery_at_home')}`}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
                  <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: C.borderStrong }} />
                  <Text style={[strong, { flex: 1 }]}>{foodName(f, lang)}</Text>
                </Pressable>
              );
            })}
            {week ? <Btn small tone="ghost" label={t('bhaji_full_list')} onPress={() => setGrocery(true)} /> : null}
          </View>
        )}
      </Sheet>
      {week ? <GrocerySheet open={open && grocery} onClose={() => setGrocery(false)} plan={weekPlanView(app.weekMenus(monday))} monday={monday} /> : null}
    </>
  );
}
