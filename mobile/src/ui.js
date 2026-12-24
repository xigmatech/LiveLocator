import React from 'react';
import { Text, TextInput, TouchableOpacity, StyleSheet, View, ActivityIndicator } from 'react-native';

export const C = { primary: '#2563eb', bg: '#f5f7fb', card: '#fff', text: '#111827', muted: '#6b7280', danger: '#dc2626', ok: '#16a34a', border: '#e5e7eb' };

export const Button = ({ title, onPress, kind = 'primary', loading, style }) => (
  <TouchableOpacity onPress={onPress} disabled={loading} activeOpacity={0.8}
    style={[s.btn, kind === 'danger' && { backgroundColor: C.danger }, kind === 'ghost' && { backgroundColor: '#e8efff' }, kind === 'ok' && { backgroundColor: C.ok }, style]}>
    {loading ? <ActivityIndicator color={kind === 'ghost' ? C.primary : '#fff'} /> :
      <Text style={[s.btnText, kind === 'ghost' && { color: C.primary }]}>{title}</Text>}
  </TouchableOpacity>
);
export const Input = (p) => <TextInput placeholderTextColor="#9ca3af" autoCapitalize="none" {...p} style={[s.input, p.style]} />;
export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
export const Title = ({ children }) => <Text style={s.title}>{children}</Text>;

export function timeAgo(ts) {
  if (!ts) return 'no location yet';
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

const s = StyleSheet.create({
  btn: { backgroundColor: C.primary, padding: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 13, fontSize: 15, color: C.text, marginBottom: 12 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  title: { fontSize: 22, fontWeight: '800', color: C.text, marginBottom: 12 },
});
