import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { ChapterSheet } from '../../components/ChapterSheet';
import { SavedMealsSheet } from '../../components/SavedMealsSheet';
import { goalLine, meRows, type MeSheet } from '../../core/bar';
import { firstName } from '../../core/todayLayout';
import { formatMoment } from '../../core/date';
import { fill, makeT } from '../../i18n';
import { useCloudSync } from '../../services/useCloudSync';
import { useApp } from '../../store/AppProvider';
import { Card, Divider, ListRow } from '../../ui/components';
import { Logo } from '../../ui/Logo';
import { C } from '../../ui/theme';
import { Page } from '../../ui/TopBar';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Me: the user's first name with their goal and pace under it (the goal
 * alone while the targets hold the weight) and the Dhyey mark beside them
 * ("Me" when no name was given), then a plain list of everything that is not
 * on the bar, each one tap from its page or its sheet. Above the list, whether
 * everything is saved to the account.
 */
export default function MeScreen() {
  const app = useApp();
  const router = useRouter();
  const { profile } = app.state;
  const t = makeT(profile.lang);
  const [sheet, setSheet] = useState<MeSheet | null>(null);
  const sync = useCloudSync();
  // Whether everything is in the account, said first on Me, so a person always knows their data is safe. Not signed in, or no sync: nothing to say.
  const syncShown = sync.status !== 'unconfigured' && sync.status !== 'off';
  const synced = sync.status === 'synced';
  const syncBad = sync.status === 'error' || sync.status === 'blocked' || sync.status === 'outdated';
  return (
    <Page
      title={firstName(profile.name) ?? t('tab_me')}
      subtitle={goalLine(profile, app.targets.hold, t)}
      right={
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          {/* The mark in the accent's word colour, which holds 4.5:1 on the soft circle in both themes. */}
          <Logo mono ink={C.accentText} size={26} />
        </View>
      }>
      {syncShown ? (
        <Card>
          <ListRow
            icon={<Ionicons name={synced ? 'cloud-done-outline' : syncBad ? 'cloud-offline-outline' : 'cloud-upload-outline'} size={18} color={synced ? C.accentText : syncBad ? C.amber : C.textDim} />}
            title={t(`sync_${sync.status}`)}
            sub={synced && sync.lastSyncAt ? fill(t('sync_last'), { when: formatMoment(sync.lastSyncAt, profile.lang) }) : undefined}
            onPress={() => router.push('/settings')}
            trailing={<Ionicons name="chevron-forward" size={16} color={C.textFaint} />}
          />
        </Card>
      ) : null}
      <Card>
        {meRows(app.state.settings.tabs).map((row, i) => (
          <View key={row.key}>
            {i > 0 ? <Divider /> : null}
            <ListRow
              icon={<Ionicons name={row.icon as IconName} size={18} color={C.textDim} />}
              title={t(row.labelKey)}
              sub={row.subKey ? t(row.subKey) : undefined}
              onPress={() => {
                if (row.sheet) setSheet(row.sheet);
                else if (row.href) router.push(row.href as never);
              }}
              trailing={<Ionicons name="chevron-forward" size={16} color={C.textFaint} />}
            />
          </View>
        ))}
      </Card>
      <SavedMealsSheet open={sheet === 'savedMeals'} onClose={() => setSheet(null)} />
      {/* Start a new chapter: one sheet in plain words, on Me. */}
      <ChapterSheet open={sheet === 'chapter'} onClose={() => setSheet(null)} />
    </Page>
  );
}
