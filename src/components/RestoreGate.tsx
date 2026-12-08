import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { fill, makeT } from '../i18n';
import { useAuth } from '../services/useAuth';
import { useCloudSync } from '../services/useCloudSync';
import { useApp } from '../store/AppProvider';
import { Btn, Card, H1, H2, Micro, P, Row, Screen, Small } from '../ui/components';
import { C } from '../ui/theme';

/**
 * Shown in place of Setup right after a sign-in on an empty device, while the
 * account's file is on its way (core/restore.ts). Setting up before it lands
 * would replace the account's profile, plan and settings, so the only ways on
 * are the file itself, Try again when it could not be fetched, or Log out,
 * which loses nothing: the device holds nothing yet. The signed-in email is
 * named, so a sign-in to the wrong account shows at once. A wait that runs past
 * SLOW_MS offers the same two buttons, so a request that hangs on a weak
 * connection never leaves the person with nothing to press.
 */
const SLOW_MS = 10_000;

export function RestoreGate() {
  const { state } = useApp();
  const { user } = useAuth();
  const cloud = useCloudSync();
  const t = makeT(state.profile.lang);
  const failed = cloud.restore === 'failed';
  const outdated = cloud.status === 'outdated';
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    <Screen>
      <View style={{ paddingTop: 36 }}>
        <H1>{t('app_name')}</H1>
      </View>
      {/* Read out as it changes, from waiting to failed and back. */}
      <View aria-live="polite">
        {failed ? (
          <Card still>
            <H2>{t('restore_failed_title')}</H2>
            <P>{outdated ? t('restore_outdated') : t('restore_failed_body')}</P>
            {cloud.error && !outdated ? <Micro>{cloud.error}</Micro> : null}
            <Row style={{ gap: 8 }}>
              <Btn label={t('restore_retry')} onPress={() => void cloud.syncNow()} style={{ flex: 1 }} />
              <Btn tone="ghost" label={t('sign_out')} onPress={() => void cloud.signOut(true)} style={{ flex: 1 }} />
            </Row>
          </Card>
        ) : (
          <Card still>
            <Row style={{ gap: 10, alignItems: 'center' }}>
              <ActivityIndicator color={C.accent} />
              <View style={{ flex: 1 }}>
                <H2>{t('restore_title')}</H2>
              </View>
            </Row>
            <Small color={C.textDim}>{fill(t('restore_sub'), { email: user?.email ?? '' })}</Small>
            {slow ? (
              <>
                <Small color={C.textDim}>{t('restore_slow')}</Small>
                <Row style={{ gap: 8 }}>
                  <Btn small tone="soft" label={t('restore_retry')} onPress={() => void cloud.syncNow()} style={{ flex: 1 }} />
                  <Btn small tone="ghost" label={t('sign_out')} onPress={() => void cloud.signOut(true)} style={{ flex: 1 }} />
                </Row>
              </>
            ) : null}
          </Card>
        )}
      </View>
    </Screen>
  );
}
