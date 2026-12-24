import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Alert, Switch, RefreshControl, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Map, Camera, Marker, UserLocation, GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { api, getBaseUrl, setBaseUrl } from './api';
import { Button, Input, Card, Title, C, timeAgo } from './ui';

const initials = (n) => n.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [url, setUrl] = useState(getBaseUrl());
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await setBaseUrl(url);
      const d = await api('POST', mode === 'login' ? '/auth/login' : '/auth/register', f, null);
      await onAuth(d.token, d.user);
    } catch (e) { Alert.alert('Error', e.message); }
    setBusy(false);
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80 }} keyboardShouldPersistTaps="handled" style={{ backgroundColor: C.bg }}>
      <Text style={{ fontSize: 32, fontWeight: '900', color: C.primary }}>📍 LiveLocator</Text>
      <Text style={{ color: C.muted, marginBottom: 28, marginTop: 4 }}>Know your family is safe. Share only with people you approve.</Text>
      {mode === 'register' && <Input placeholder="Your name" value={f.name} autoCapitalize="words" onChangeText={(name) => setF({ ...f, name })} />}
      <Input placeholder="Email" keyboardType="email-address" value={f.email} onChangeText={(email) => setF({ ...f, email })} />
      <Input placeholder="Password (min 6)" secureTextEntry value={f.password} onChangeText={(password) => setF({ ...f, password })} />
      <Button title={mode === 'login' ? 'Log in' : 'Create account'} onPress={submit} loading={busy} />
      <TouchableOpacity onPress={() => setMode(mode === 'login' ? 'register' : 'login')} style={{ padding: 16, alignItems: 'center' }}>
        <Text style={{ color: C.primary }}>{mode === 'login' ? "New here? Create an account" : 'Have an account? Log in'}</Text>
      </TouchableOpacity>
      <Text style={{ color: C.muted, fontSize: 12, marginTop: 20, marginBottom: 4 }}>Server URL</Text>
      <Input value={url} onChangeText={setUrl} keyboardType="url" />
    </ScrollView>
  );
}

// Free OpenStreetMap tiles from OpenFreeMap: no API key, no billing account.
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// GeoJSON polygon approximating the GPS accuracy circle (radius in metres).
const circle = (lat, lng, radius) => {
  const dLat = radius / 111320;
  const dLng = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
};

export function MapScreen({ me, myLoc, people, reload }) {
  const camera = useRef(null);
  const [selId, setSelId] = useState(null);
  const withLoc = people.filter((p) => p.lat != null);
  const sel = withLoc.find((p) => p.userId === selId); // always the latest position

  const focus = (lng, lat) => camera.current?.easeTo({ center: [lng, lat], zoom: 15, duration: 600 });
  const fit = () => {
    const pts = [...withLoc.map((p) => [p.lng, p.lat]), ...(myLoc ? [[myLoc.longitude, myLoc.latitude]] : [])];
    if (pts.length === 1) focus(...pts[0]);
    if (pts.length < 2) return;
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    camera.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
      { padding: { top: 80, right: 60, bottom: 260, left: 60 }, duration: 600 });
  };
  useEffect(() => { fit(); /* eslint-disable-next-line */ }, [withLoc.length, !!myLoc]);

  const openInMaps = (p) => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`);
  const directions = (p) => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`);
  return (
    <View style={{ flex: 1 }}>
      <Map style={{ flex: 1 }} mapStyle={MAP_STYLE} attributionPosition={{ top: 40, right: 8 }} onDidFinishLoadingMap={fit}>
        <Camera ref={camera} initialViewState={{ center: [myLoc?.longitude ?? 74.3, myLoc?.latitude ?? 31.5], zoom: 11 }} />
        <UserLocation />
        {withLoc.filter((p) => p.accuracy).map((p) => (
          <GeoJSONSource key={p.userId} id={`acc-${p.userId}`} data={circle(p.lat, p.lng, p.accuracy)}>
            <Layer id={`acc-fill-${p.userId}`} type="fill" paint={{ 'fill-color': C.primary, 'fill-opacity': 0.12 }} />
          </GeoJSONSource>
        ))}
        {withLoc.map((p) => (
          <Marker key={p.userId} lngLat={[p.lng, p.lat]} onPress={() => setSelId(p.userId)}>
            <View style={st.pin}><Text style={st.pinText}>{initials(p.name)}</Text></View>
          </Marker>
        ))}
      </Map>
      <View style={st.sheet}>
        {people.length === 0 ? (
          <Text style={{ color: C.muted }}>No one yet. Open the People tab and request a family member's location.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {people.map((p) => (
              <TouchableOpacity key={p.userId} style={[st.chip, selId === p.userId && { borderColor: C.primary }]}
                onPress={() => { setSelId(p.userId); if (p.lat != null) focus(p.lng, p.lat); }}>
                <Text style={{ fontWeight: '700', color: C.text }}>{p.name}</Text>
                <Text style={{ color: p.sharing ? C.muted : C.danger, fontSize: 12 }}>{p.sharing ? timeAgo(p.updatedAt) : 'Sharing paused'}</Text>
                {p.battery != null && <Text style={{ fontSize: 12, color: C.muted }}>🔋 {Math.round(p.battery * 100)}%</Text>}
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
        {sel && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Button title="Open in Google Maps" onPress={() => openInMaps(sel)} style={{ flex: 1 }} />
            <Button title="Directions" kind="ghost" onPress={() => directions(sel)} style={{ flex: 1 }} />
          </View>
        )}
      </View>
    </View>
  );
}

export function PeopleScreen({ reload }) {
  const [d, setD] = useState({ incoming: [], outgoing: [], following: [], watchers: [] });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => { try { setD(await api('GET', '/connections')); } catch {} }, []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const act = async (fn) => { try { await fn(); await load(); reload(); } catch (e) { Alert.alert('Error', e.message); } };
  const request = async () => {
    if (!email.trim()) return;
    setBusy(true);
    await act(async () => { await api('POST', '/connections', { email }); setEmail(''); Alert.alert('Request sent', 'They need to approve before you can see their location.'); });
    setBusy(false);
  };
  const confirmRemove = (c, text) => Alert.alert(text, c.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Yes', style: 'destructive', onPress: () => act(() => api('DELETE', `/connections/${c.id}`)) }]);

  const Row = ({ c, children }) => (
    <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={st.avatar}><Text style={{ color: '#fff', fontWeight: '800' }}>{initials(c.name)}</Text></View>
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: C.text }}>{c.name}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{c.email}</Text></View>
      {children}
    </Card>
  );
  const Sec = ({ t, list, render }) => list.length ? <><Text style={st.sec}>{t}</Text>{list.map((c) => <Row key={c.id} c={c}>{render(c)}</Row>)}</> : null;

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: 56 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <Title>People</Title>
      <Card>
        <Text style={{ fontWeight: '700', marginBottom: 8 }}>Request someone's location</Text>
        <Input placeholder="Their account email" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <Button title="Send request" onPress={request} loading={busy} />
      </Card>
      <Sec t="Wants to see your location" list={d.incoming} render={(c) => (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Button title="Allow" kind="ok" style={st.small} onPress={() => act(() => api('POST', `/connections/${c.id}/respond`, { accept: true }))} />
          <Button title="Deny" kind="danger" style={st.small} onPress={() => act(() => api('POST', `/connections/${c.id}/respond`, { accept: false }))} />
        </View>)} />
      <Sec t="Waiting for their approval" list={d.outgoing} render={(c) => <Button title="Cancel" kind="ghost" style={st.small} onPress={() => act(() => api('DELETE', `/connections/${c.id}`))} />} />
      <Sec t="You can see" list={d.following} render={(c) => <Button title="Remove" kind="ghost" style={st.small} onPress={() => confirmRemove(c, 'Stop following?')} />} />
      <Sec t="Can see you" list={d.watchers} render={(c) => <Button title="Revoke" kind="danger" style={st.small} onPress={() => confirmRemove(c, 'Stop sharing with?')} />} />
    </ScrollView>
  );
}

export function SettingsScreen({ me, setMe, mode, onLogout }) {
  const toggle = async (v) => { try { const d = await api('PATCH', '/me', { sharingEnabled: v }); setMe(d.user); } catch (e) { Alert.alert('Error', e.message); } };
  const del = () => Alert.alert('Delete account?', 'This permanently removes your account and location data.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => { try { await api('DELETE', '/me'); onLogout(); } catch (e) { Alert.alert('Error', e.message); } } },
  ]);
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: 56 }}>
      <Title>Settings</Title>
      <Card><Text style={{ fontWeight: '800', fontSize: 16 }}>{me.name}</Text><Text style={{ color: C.muted }}>{me.email}</Text></Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }}>Share my location</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>Turn off to pause for everyone instantly.</Text>
        </View>
        <Switch value={me.sharingEnabled} onValueChange={toggle} />
      </Card>
      <Card>
        <Text style={{ fontWeight: '700' }}>Location permission</Text>
        <Text style={{ color: mode === 'background' ? C.ok : C.danger, marginTop: 4 }}>
          {mode === 'background' ? 'Always on — updates in background' : mode === 'foreground' ? 'Only while app is open' : 'Denied'}
        </Text>
        {mode !== 'background' && <Button title="Open phone settings" kind="ghost" style={{ marginTop: 8 }} onPress={() => Linking.openSettings()} />}
      </Card>
      <Button title="Log out" kind="ghost" onPress={onLogout} style={{ marginBottom: 10 }} />
      <Button title="Delete account" kind="danger" onPress={del} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  pin: { backgroundColor: C.primary, borderColor: '#fff', borderWidth: 3, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  pinText: { color: '#fff', fontWeight: '800' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', padding: 14, paddingBottom: 18, borderTopLeftRadius: 20, borderTopRightRadius: 20, elevation: 8 },
  chip: { borderWidth: 2, borderColor: C.border, borderRadius: 12, padding: 10, marginRight: 8, minWidth: 110 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  sec: { color: C.muted, fontWeight: '700', marginTop: 14, marginBottom: 8, textTransform: 'uppercase', fontSize: 12 },
  small: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
});
