import { Redirect, Stack, usePathname, useSegments } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Platform, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BreakOverlay } from '../components/BreakOverlay';
import { BreakToast } from '../components/BreakToast';
import { HeaderBack } from '../components/HeaderBack';
import { paletteOf } from '../core/palette';
import { pageTitle } from '../core/screenTitle';
import { readLook, writeLook } from '../core/startLook';
import { makeT } from '../i18n';
import { FeedbackProvider } from '../services/feedback';
import { firebaseEnabled } from '../services/firebase';
import { configureNotifyGate } from '../services/notify';
import { enableAutostart } from '../services/platform';
import { AIProvider } from '../services/useAI';
import { useAuth } from '../services/useAuth';
import { CloudSyncProvider } from '../services/useCloudSync';
import { useCoachMonitor } from '../services/useCoachMonitor';
import { BreakMonitorProvider } from '../services/useBreakMonitor';
import { usePhotoQueue } from '../services/usePhotoQueue';
import { useScheduledReminders } from '../services/useScheduledReminders';
import { useNotificationResponses } from '../services/useNotificationResponses';
import { useSteps } from '../services/useSteps';
import { useUsageTracker } from '../services/useUsageTracker';
import { usePushSync } from '../services/usePushSync';
import { useWorkSchedule } from '../services/useWorkSchedule';
import { AppProvider, useApp } from '../store/AppProvider';
import { applyTextScale, applyTheme, C, paletteNow, themeMode, type ThemeMode } from '../ui/theme';

/**
 * The tabs sit under every other page: a link or a reload that opens a page of
 * the stack (/settings, /plan?date=…) still has the tabs beneath it, so its
 * back arrow goes somewhere. expo-router 57 names this `anchor`
 * (`initialRouteName` is its deprecated name); it is used only when a link
 * opens the app, not when the app moves between its own pages.
 */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  // Gesture Handler's root view: the puzzle board's pan is the app's one use of it, and on Android a gesture works only under a root.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProvider>
        <Themed>
          <FeedbackProvider>
            <BreakMonitorProvider>
              <AIProvider>
                <CloudSyncProvider>
                  <AppShell />
                </CloudSyncProvider>
              </AIProvider>
            </BreakMonitorProvider>
          </FeedbackProvider>
        </Themed>
      </AppProvider>
    </GestureHandlerRootView>
  );
}

/** The browser's own storage on the web; null on a phone, in the static render, or where the browser blocks it. */
function webStorage(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Picks dark or light from the setting and the phone, and the palette the user chose, applies them before the tree renders, and remounts on change.
 * The store loads after the first render, so on the web the first frames use the look kept from last time (core/startLook.ts), the one the page's
 * start script already painted, instead of the default; the store's own choice takes over as soon as it is loaded.
 */
function Themed({ children }: { children: React.ReactNode }) {
  const { state, ready } = useApp();
  const system = useColorScheme();
  const [kept] = useState(() => readLook(webStorage()));
  const appearance = ready || !kept ? state.settings.appearance : kept.appearance;
  const palette = paletteOf(ready || !kept ? state.settings.palette : kept.palette);
  const mode: ThemeMode = appearance === 'system' ? (system === 'light' ? 'light' : 'dark') : appearance;
  // Swap the palette before paint, then remount the tree so every component reads the new colours.
  const scale = state.settings.textScale || 1;
  const lang = state.profile.lang;
  const [applied, setApplied] = useState<string>(`${themeMode()}-${paletteNow()}-1`);
  useLayoutEffect(() => {
    applyTheme(mode, palette);
    applyTextScale(scale);
    // Deliberate: the remount must follow the palette swap, and nothing else re-renders this subtree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApplied(`${mode}-${palette}-${scale}`);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.background = C.bg;
      document.documentElement.style.colorScheme = mode;
      document.body.style.background = C.bg;
      // Both theme-color tags (light and dark) take the chosen look, so the setting beats the phone's when they differ.
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', C.bg));
    } else {
      // The root view behind the app, seen in screen transitions and behind the keyboard, takes the same colour.
      SystemUI.setBackgroundColorAsync(C.bg).catch(() => {});
    }
  }, [mode, palette, scale]);
  // Keep the two choices for the next time the page opens (only once the store has spoken: before that, the settings are the defaults).
  useEffect(() => {
    if (ready) writeLook(webStorage(), { appearance, palette });
  }, [ready, appearance, palette]);
  // The page's language follows the profile, so screen readers and the browser read Marathi and Hindi as such.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = lang;
  }, [lang]);
  return <View key={applied} style={{ flex: 1, backgroundColor: C.bg }}>{children}</View>;
}

/** Inside the provider, so the trackers can reach the store. */
function AppShell() {
  useUsageTracker();
  useScheduledReminders();
  useNotificationResponses();
  useSteps();
  usePhotoQueue();
  useWorkSchedule();
  usePushSync();
  useCoachMonitor();
  const { user, ready: authReady } = useAuth();
  const { notifyGapMinutes, quietStartHour, quietEndHour } = useApp().state.settings;
  useEffect(() => {
    configureNotifyGate({ gapMinutes: notifyGapMinutes || 60, quietStartHour, quietEndHour });
  }, [notifyGapMinutes, quietStartHour, quietEndHour]);
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const { ready: stateReady, state: appState } = useApp();
  const t = makeT(appState.profile.lang);

  // The break monitor is only useful if it is running, so the Windows shell
  // registers itself to start with the machine. Idempotent, and a no-op in a
  // browser or on a phone, where there is nothing to register with.
  useEffect(() => {
    enableAutostart().catch(() => {});
  }, []);

  // Everything past the front door belongs to an account. The welcome page
  // and the login are the door; anywhere else without a session goes to it.
  const open = segments[0] === 'login' || segments[0] === 'welcome';
  if (firebaseEnabled && stateReady && authReady && !user && !open) {
    return <Redirect href="/welcome" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* The browser tab says which page this is; expo-router leaves the title to the app. */}
      {Platform.OS === 'web' ? (
        <Head>
          <title>{pageTitle(pathname, t)}</title>
        </Head>
      ) : null}
      {/* Dark icons on a light page, light icons on a dark one. AppShell remounts with the theme, so this is read fresh. */}
      <StatusBar style={themeMode() === 'light' ? 'dark' : 'light'} />
      <Stack
        screenOptions={{
            headerStyle: { backgroundColor: C.bgAlt },
            headerTintColor: C.text,
            headerTitleStyle: { fontWeight: '500' },
            contentStyle: { backgroundColor: C.bg },
            // A back button a finger wide, named in the person's language, on every page with a header.
            headerLeft: ({ tintColor }) => <HeaderBack label={t('hdr_back')} tintColor={tintColor} />,
          }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="admin" options={{ title: t('hdr_admin') }} />
        <Stack.Screen name="journey" options={{ title: t('hdr_journey') }} />
        <Stack.Screen name="records" options={{ title: t('hdr_records') }} />
        <Stack.Screen name="history" options={{ title: t('hdr_history') }} />
        <Stack.Screen name="reports" options={{ title: t('rep_title') }} />
        <Stack.Screen name="puzzle" options={{ title: t('zip_title') }} />
        <Stack.Screen name="plan" options={{ title: t('hdr_plan') }} />
        <Stack.Screen name="settings" options={{ title: t('hdr_settings') }} />
        <Stack.Screen name="customize" options={{ title: t('hdr_customize') }} />
        <Stack.Screen name="photo" options={{ title: t('hdr_photo') }} />
        <Stack.Screen name="sleep" options={{ title: t('hdr_sleep') }} />
        <Stack.Screen name="memory" options={{ title: t('hdr_memory') }} />
        <Stack.Screen name="routine" options={{ title: t('pattern_title') }} />
        <Stack.Screen name="guide" options={{ title: t('hdr_guide') }} />
        <Stack.Screen name="tour" options={{ headerShown: false }} />
        <Stack.Screen name="foods" options={{ title: t('hdr_foods') }} />
        <Stack.Screen name="recipes" options={{ title: t('hdr_recipes') }} />
        <Stack.Screen name="session" options={{ title: t('hdr_session') }} />
        <Stack.Screen name="scan" options={{ title: t('hdr_scan') }} />
        <Stack.Screen name="permissions" options={{ headerShown: false }} />
      </Stack>
      <BreakOverlay />
      <BreakToast />
    </View>
  );
}
