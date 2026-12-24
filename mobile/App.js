import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, loadSession, setToken } from './src/api';
import { startTracking, stopTracking, watchForeground } from './src/tracking';
import { AuthScreen, MapScreen, PeopleScreen, SettingsScreen } from './src/screens';
import { C } from './src/ui';

const TABS = [['map', '🗺️', 'Map'], ['people', '👨‍👩‍👧', 'People'], ['settings', '⚙️', 'Settings']];

export default function App() {
  return <SafeAreaProvider><Root /></SafeAreaProvider>;
}

function Root() {
  const insets = useSafeAreaInsets(); // keeps the tab bar above Android's navigation buttons
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('map');
  const [people, setPeople] = useState([]);
  const [myLoc, setMyLoc] = useState(null);
  const [mode, setMode] = useState('denied');
  const watcher = useRef(null);

  useEffect(() => {
    (async () => {
      try { if (await loadSession()) setMe((await api('GET', '/me')).user); } catch (e) { if (e.status === 401) await setToken(null); }
      setReady(true);
    })();
  }, []);

  const reload = useCallback(async () => {
    try { setPeople((await api('GET', '/locations')).people); } catch {}
  }, []);

  // While logged in: share my location + poll family locations
  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      const m = await startTracking();
      if (!alive) return;
      setMode(m);
      if (m !== 'denied') watcher.current = await watchForeground((l) => setMyLoc(l.coords));
    })();
    reload();
    const t = setInterval(reload, 10000);
    return () => { alive = false; clearInterval(t); watcher.current?.remove(); };
  }, [me?.id, reload]);

  const onAuth = async (token, user) => { await setToken(token); setMe(user); };
  const logout = async () => { await stopTracking(); await setToken(null); setMe(null); setPeople([]); setTab('map'); };

  if (!ready) return <View style={st.center}><ActivityIndicator size="large" color={C.primary} /></View>;
  if (!me) return <><StatusBar style="dark" /><AuthScreen onAuth={onAuth} /></>;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        {tab === 'map' && <MapScreen me={me} myLoc={myLoc} people={people} reload={reload} />}
        {tab === 'people' && <PeopleScreen reload={reload} />}
        {tab === 'settings' && <SettingsScreen me={me} setMe={setMe} mode={mode} onLogout={logout} />}
      </View>
      <View style={[st.bar, { paddingBottom: insets.bottom + 8 }]}>
        {TABS.map(([k, icon, label]) => (
          <TouchableOpacity key={k} style={st.tab} onPress={() => setTab(k)}>
            <Text style={{ fontSize: 20 }}>{icon}</Text>
            <Text style={{ fontSize: 11, color: tab === k ? C.primary : C.muted, fontWeight: tab === k ? '700' : '400' }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: C.border, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center' },
});
