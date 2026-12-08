import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { View } from 'react-native';
import { addDays } from '../core/date';
import { foodName } from '../core/foods';
import { bhajiSlots, nextWeekDates, toBring, WEEK_AHEAD_DONE, weekAheadShown } from '../core/pantry';
import { fill, makeT } from '../i18n';
import { useApp } from '../store/AppProvider';
import { Btn, Card, Divider, H3, ListRow, Row, Small } from '../ui/components';
import { C } from '../ui/theme';
import { BhajiSheet } from './BhajiSheet';
import { SuggestSheet } from './SuggestSheet';

/**
 * Under Today's menu, two quiet lines that ask nothing: "What can I eat?" for
 * what is left today, what is at home first, and tomorrow's bhaji with what of
 * it is not at home, to change it or tick it off any day. On a Sunday, and
 * only then, it asks once about next week: its bhaji and what to buy. Looked
 * over or waved away, it is gone until the next Sunday (core/pantry.ts
 * `weekAheadShown`); the two lines stay, so nothing needs the question.
 */
export function PlanAhead() {
  const app = useApp();
  const { state, today, budget } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const foods = app.planFoods;
  const [sheet, setSheet] = useState<'tomorrow' | 'week' | null>(null);
  const [suggest, setSuggest] = useState(false);

  const tomorrow = addDays(today, 1);
  const tomorrowMenu = app.menuOn(tomorrow);
  const names = bhajiSlots(tomorrowMenu, foods)
    .map((b) => foods.find((f) => f.id === b.foodId))
    .filter((f, i, all) => !!f && all.indexOf(f) === i)
    .map((f) => foodName(f!, lang));
  const bring = toBring([tomorrowMenu], foods, app.home).length;
  const tomorrowSub = names.length === 0 ? t('ahead_tomorrow_none') : `${names.join(', ')}${bring > 0 ? ` · ${fill(t('grocery_left'), { n: bring })}` : ''}`;

  const sunday = weekAheadShown(today, app.actionsDoneToday.includes(WEEK_AHEAD_DONE));
  const week = nextWeekDates(today);
  const weekBring = sunday ? toBring(week.map((d) => app.menuOn(d)), foods, app.home).length : 0;
  // Looked over or waved away, the question is answered for this Sunday.
  const doneWeek = () => {
    if (!app.actionsDoneToday.includes(WEEK_AHEAD_DONE)) app.toggleAction(WEEK_AHEAD_DONE);
  };

  return (
    <Card>
      {sunday ? (
        <View style={{ gap: 8 }}>
          <Row style={{ gap: 8 }}>
            <Ionicons name="calendar-outline" size={20} color={C.accentText} />
            <View style={{ flex: 1 }}>
              <H3>{t('ahead_week_title')}</H3>
            </View>
          </Row>
          <Small>{weekBring > 0 ? fill(t('ahead_week_body'), { n: weekBring }) : t('ahead_week_body_home')}</Small>
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Btn small label={t('ahead_week_open')} onPress={() => setSheet('week')} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn small tone="ghost" label={t('ahead_week_skip')} onPress={doneWeek} />
            </View>
          </Row>
          <Divider />
        </View>
      ) : null}
      <View>
        <ListRow
          icon={<Ionicons name="restaurant-outline" size={20} color={C.accentText} />}
          title={t('ahead_eat_title')}
          sub={budget.remaining > 0 ? fill(t('ahead_eat_sub'), { kcal: budget.remaining }) : t('ahead_eat_over')}
          onPress={() => setSuggest(true)}
          trailing={<Ionicons name="chevron-forward" size={18} color={C.textFaint} />}
        />
        <Divider />
        <ListRow
          icon={<Ionicons name="leaf-outline" size={20} color={C.accentText} />}
          title={t('ahead_tomorrow_title')}
          sub={tomorrowSub}
          onPress={() => setSheet('tomorrow')}
          trailing={<Ionicons name="chevron-forward" size={18} color={C.textFaint} />}
        />
      </View>
      <BhajiSheet open={sheet === 'tomorrow'} onClose={() => setSheet(null)} dates={[tomorrow]} title={t('ahead_tomorrow_title')} />
      <BhajiSheet
        open={sheet === 'week'}
        onClose={() => {
          setSheet(null);
          doneWeek();
        }}
        dates={week}
        title={t('ahead_week_title')}
        week
      />
      <SuggestSheet open={suggest} onClose={() => setSuggest(false)} />
    </Card>
  );
}
