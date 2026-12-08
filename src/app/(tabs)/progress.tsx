import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LastSevenDays } from '../../components/LastSevenDays';
import { StreakCard } from '../../components/StreakCard';
import { TopBarActions } from '../../components/TopBarActions';
import { useGame } from '../../components/useGame';
import { WeightTrendCard } from '../../components/WeightTrendCard';
import { abhyasProgress } from '../../core/abhyasView';
import { oldProgressLink } from '../../core/progress';
import { fill, makeT } from '../../i18n';
import { useNow } from '../../services/useClock';
import { useApp } from '../../store/AppProvider';
import { Bar, Card, Divider, Micro } from '../../ui/components';
import { C, F, lh, S } from '../../ui/theme';
import { Page } from '../../ui/TopBar';

/**
 * Progress. Its old sections are pages of their own now: an older link that
 * names the coach or the charts (?s=) goes there, and the link is cleared
 * first, so coming back to Progress later never sends the person off again.
 */
export default function ProgressTab() {
  const navigation = useNavigation<{ setParams: (params: { s?: string }) => void }>();
  const router = useRouter();
  const { s } = useLocalSearchParams<{ s?: string | string[] }>();
  const target = oldProgressLink(s);
  const linked = s !== undefined;
  useEffect(() => {
    if (!linked) return;
    // After this commit: on a cold load the web address follows the navigation only after the screens' first effects.
    const id = setTimeout(() => {
      navigation.setParams({ s: undefined });
      if (target) router.replace(target);
    }, 0);
    return () => clearTimeout(id);
  }, [linked, target, navigation, router]);
  return target ? null : <Progress />;
}

/**
 * Progress, in three cards and a row or two: the weight (the smoothed weight, its change, the line, the start and the goal; a tap
 * opens the weight entry), the last seven days (a circle a day, how many were fully logged and the average eaten, the reports
 * and the calendar), and the streak with three medals (the whole shelf a tap away, with the calendar). Under them the climb and,
 * while the user has a list, the routine's week. Today's nutrition is on Food, and History there too.
 */
function Progress() {
  const app = useApp();
  const router = useRouter();
  const g = useGame();
  const lang = app.state.profile.lang;
  const t = makeT(lang);
  const strong = { color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' } as const;

  return (
    <Page title={t('tab_progress')} alt={lang === 'en' ? undefined : t('tab_progress')} right={<TopBarActions />}>
      <WeightTrendCard />
      <LastSevenDays />
      <StreakCard />
      <Card>
        <Pressable
          onPress={() => router.push('/journey')}
          accessibilityRole="button"
          accessibilityLabel={t('journey_title')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="flag-outline" size={20} color={C.cyan} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={strong}>{t('journey_title')}</Text>
            <Bar value={g.progress * 100} max={100} color={C.cyan} />
          </View>
          <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
        </Pressable>
        <AbhyasWeek />
      </Card>
    </Page>
  );
}

/**
 * "Routine" over "18 of 21 this week · 5-day streak", a tap to the Routine
 * page (the route stays /abhyas); nothing while the list is empty. On its own, so the minute clock a
 * running timer needs re-renders this row and not the whole page.
 */
function AbhyasWeek() {
  const app = useApp();
  const router = useRouter();
  const now = useNow();
  const t = makeT(app.state.profile.lang);
  const p = abhyasProgress(app.abhyas, app.today, now);
  if (!p) return null;
  const facts = [p.total > 0 ? fill(t('abh_week'), { n: p.done, m: p.total }) : null, p.streak > 0 ? fill(t('abh_streak_n'), { n: p.streak }) : null].filter((x): x is string => x !== null);
  // Under the climb, in the same card.
  return (
    <>
      <Divider />
      <Pressable
        onPress={() => router.push('/abhyas')}
        accessibilityRole="button"
        accessibilityLabel={[t('abhyas'), ...facts].join(', ')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
        <Ionicons name="book-outline" size={20} color={C.accentText} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' }}>{t('abhyas')}</Text>
          {facts.length > 0 ? <Micro color={C.textDim}>{facts.join(' · ')}</Micro> : null}
        </View>
        <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
      </Pressable>
    </>
  );
}
