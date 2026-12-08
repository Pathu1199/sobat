import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { medalFace, shelf, shelfPreview, shelfSpoken, shelfWords } from '../core/medals';
import { shieldNote } from '../core/shield';
import { fill, makeT } from '../i18n';
import { useApp } from '../store/AppProvider';
import { Card, Divider, Small } from '../ui/components';
import { C, F, lh, S, TITLE_WEIGHT } from '../ui/theme';
import { MedalArt } from './MedalArt';
import { useMedals } from './useRewards';

/**
 * Progress's streak and medals: the days in a row with a flame, and under it the shield's word while there is a streak ("Shield
 * ready…", "Shield used this week.") or the best run while there is none; then three medals (core/medals.ts `shelfPreview`: the
 * best of each track earned, else the next to earn, faded) and a tap to the whole shelf with the calendar.
 */
export function StreakCard() {
  const app = useApp();
  const router = useRouter();
  const { streakDays, bestStreakDays, streakCovered, today } = app;
  const t = makeT(app.state.profile.lang);
  const { input } = useMedals();
  const tiles = useMemo(() => shelfPreview(shelf(input)), [input]);
  const title = streakDays === 0 ? t('progress_streak_none') : streakDays === 1 ? t('progress_streak_one') : fill(t('progress_streak_n'), { n: streakDays });
  const sub =
    streakDays > 0
      ? t(shieldNote(streakCovered, today) === 'used' ? 'shield_used' : 'shield_ready')
      : bestStreakDays > 0
        ? fill(t('tile_best'), { n: bestStreakDays })
        : t('progress_streak_start');

  return (
    <Card>
      <View accessible accessibilityLabel={`${title}. ${sub}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="flame" size={22} color={C.goldInk} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontSize: F.title, lineHeight: lh(F.title), fontWeight: TITLE_WEIGHT }}>{title}</Text>
          <Small color={C.textDim}>{sub}</Small>
        </View>
      </View>
      <Divider />
      <View style={{ flexDirection: 'row' }}>
        {tiles.map((tile) => (
          <View key={tile.key} accessible accessibilityLabel={shelfSpoken(tile, t)} style={{ flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 2 }}>
            <MedalArt size={48} face={medalFace(tile.track, tile.n)} faded={!tile.earned} />
            <Text numberOfLines={2} style={{ color: C.text, fontSize: F.small, lineHeight: lh(F.small), fontWeight: '500', textAlign: 'center' }}>
              {shelfWords(tile, t).label}
            </Text>
          </View>
        ))}
      </View>
      <Pressable
        onPress={() => router.push('/records')}
        accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: S.touch, opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ color: C.accentText, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '600' }}>{t('progress_all_medals')}</Text>
        <Ionicons name="chevron-forward" size={16} color={C.accentText} />
      </Pressable>
    </Card>
  );
}
