import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatQty } from '../core/basket';
import { foodName, unitName } from '../core/foods';
import { avoidedFoodIds, type PlanLine } from '../core/routine';
import { lineInfo, sameKcalSwaps } from '../core/weekPlan';
import { makeT } from '../i18n';
import { useApp } from '../store/AppProvider';
import { Small } from '../ui/components';
import { C, F, lh, S } from '../ui/theme';
import { FoodThumb } from './FoodDetailSheet';

/**
 * What can take a planned line's place at about its calories, the amount set
 * to match (core/weekPlan.ts `sameKcalSwaps`): what is at home first, marked
 * so, then the closest. Each row's house at its end ticks the food as at home
 * or not, the same tick as the shopping list's, so a food not in the plan
 * (matki, when the plan has vatana) can be marked where it is offered.
 */
export function SwapOptions({ line, onPick }: { line: PlanLine; onPick: (next: PlanLine) => void }) {
  const app = useApp();
  const { state } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const foods = app.planFoods;
  const avoided = useMemo(() => avoidedFoodIds(state.routine), [state.routine]);
  const options = useMemo(() => sameKcalSwaps(line, app.foods, avoided, app.home), [line, app.foods, avoided, app.home]);
  const strong = { color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' } as const;
  const small = { color: C.textDim, fontSize: F.small, lineHeight: lh(F.small) } as const;

  if (options.length === 0) return <Small color={C.textFaint}>{t('swap_none')}</Small>;
  return (
    <View>
      {options.map((s) => {
        const f = foods.find((x) => x.id === s.line.foodId);
        const info = lineInfo(s.line, foods, lang);
        if (!f || !info) return null;
        const name = foodName(f, lang);
        return (
          <View key={s.line.foodId} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Pressable
              onPress={() => onPick(s.line)}
              accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
              <FoodThumb food={f} lang={lang} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={strong}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={small}>
                  {`${formatQty(s.line.qty)} ${unitName(info.unit, lang)} · ${info.grams} g`}
                  {s.home ? <Text style={{ color: C.green, fontWeight: '600' }}>{` · ${t('grocery_at_home')}`}</Text> : null}
                </Text>
              </View>
              <Text style={[small, { color: C.text, fontWeight: '500' }]}>{s.kcal}</Text>
              <Text style={[small, { color: s.diff > 0 ? C.amber : s.diff < 0 ? C.green : C.textDim, width: 40, textAlign: 'right' }]}>
                {s.diff === 0 ? '±0' : s.diff > 0 ? `+${s.diff}` : `${s.diff}`}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => app.togglePantry(f.id)}
              accessibilityRole="checkbox"
              aria-checked={s.home}
              accessibilityLabel={`${name}, ${t('grocery_at_home')}`}
              hitSlop={4}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.cardAlt : 'transparent' })}>
              <Ionicons name={s.home ? 'home' : 'home-outline'} size={18} color={s.home ? C.green : C.textFaint} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
