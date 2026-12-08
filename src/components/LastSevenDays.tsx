import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { lastSevenDays, recentIntake, weekCount, type WeekDay } from '../core/progress';
import { stripDayLabel, stripSince } from '../core/weekStrip';
import { fill, makeT, numberText } from '../i18n';
import { useApp } from '../store/AppProvider';
import { usePerfectOn } from '../store/usePerfectOn';
import { useRecordOn } from '../store/useRecordOn';
import { Btn, Card, Micro, Row, Small } from '../ui/components';
import { C, F, lh } from '../ui/theme';

/** A day's circle across, and its touch box: a finger tall, a seventh of the card wide. */
const DOT = 36;
const DAY_HEIGHT = 64;

/**
 * Progress's last seven days: a circle a day, oldest first and today last (core/progress.ts `lastSevenDays`), each with its
 * weekday under it; a tap opens the day on Today. Under them how many were fully logged and the average eaten on the complete
 * ones (amber when it is more than 5% off the goal), then the reports and the calendar with the medals.
 */
export function LastSevenDays() {
  const app = useApp();
  const router = useRouter();
  const { state, today, targets } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const recordOn = useRecordOn();
  const perfectOn = usePerfectOn();
  const since = stripSince(state.profile, state.meals, today);
  const days = useMemo(() => lastSevenDays({ today, since, recordOn, perfectOn }), [today, since, recordOn, perfectOn]);
  const intake = useMemo(() => recentIntake({ today, since, meals: state.meals, recordOn }), [today, since, state.meals, recordOn]);
  const count = weekCount(days);
  const avgOff = intake !== null && Math.abs(intake.avg - targets.kcal) > targets.kcal * 0.05;
  const line = [count.of > 0 ? fill(t('progress_week_full'), { n: count.n, m: count.of }) : null, intake ? fill(t('progress_week_avg'), { avg: numberText(intake.avg) }) : null].filter(
    (x): x is string => x !== null,
  );

  return (
    <Card>
      <Micro color={C.textDim}>{t('progress_last7')}</Micro>
      <View style={{ flexDirection: 'row' }}>
        {days.map((d) => {
          const label = stripDayLabel(d, lang);
          return (
            <Pressable
              key={d.date}
              onPress={() => router.navigate({ pathname: '/', params: { date: d.date } })}
              accessibilityRole="button"
              accessibilityLabel={d.look === 'gold' ? `${label}, ${t('perfect_day')}` : label}
              accessibilityHint={t('progress_day_hint')}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: DAY_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
              <DayCircle d={d} />
              <Text numberOfLines={1} style={{ color: d.isToday ? C.accentText : C.textDim, fontSize: F.small, lineHeight: lh(F.small), fontWeight: d.isToday ? '600' : '400' }}>
                {t(`wd_${d.weekday}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {line.length > 0 ? <Small color={avgOff ? C.amber : C.textDim}>{line.join(' · ')}</Small> : null}
      <Row style={{ gap: 8 }}>
        <Btn small tone="soft" label={t('rep_title')} onPress={() => router.push('/reports')} style={{ flex: 1 }} />
        <Btn small tone="soft" label={t('progress_calendar')} onPress={() => router.push('/records')} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}

/** One day's circle. The day's words are its button's name, so the circle is hidden from a screen reader. Today keeps a ring once it is full or gold. */
function DayCircle({ d }: { d: WeekDay }) {
  const look = d.look;
  const circle =
    look === 'full'
      ? { backgroundColor: C.accent }
      : look === 'gold'
        ? { backgroundColor: C.goldSoft, borderWidth: 2, borderColor: C.gold }
        : look === 'free'
          ? { backgroundColor: C.cardAlt }
          : look === 'today'
            ? { borderWidth: 2, borderColor: C.accentText }
            : look === 'missing'
              ? { borderWidth: 2, borderColor: C.amber }
              : look === 'skipped'
                ? { backgroundColor: C.cardAlt, borderWidth: 1, borderColor: C.textFaint }
                : { borderWidth: 1, borderColor: C.border };
  const ringed = d.isToday && look !== 'today';
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: DOT + 8, height: DOT + 8, borderRadius: (DOT + 8) / 2, borderWidth: ringed ? 2 : 0, borderColor: C.accentText, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[{ width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' }, circle]}>
        {look === 'full' ? <Ionicons name="checkmark" size={18} color={C.onAccent} /> : null}
        {look === 'gold' ? <Ionicons name="star" size={16} color={C.goldInk} /> : null}
        {look === 'free' ? <Text style={{ color: C.textDim, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '600' }}>–</Text> : null}
        {look === 'today' ? <Text style={{ color: C.accentText, fontSize: F.small, lineHeight: lh(F.small, true), fontWeight: '600', fontVariant: ['tabular-nums'] }}>{d.day}</Text> : null}
      </View>
    </View>
  );
}
