import * as SecureStore from 'expo-secure-store';

// Default API URL (live server). For local testing set EXPO_PUBLIC_API_URL, e.g. http://192.168.1.10:4000
// (Android emulator: http://10.0.2.2:4000). Can also be changed on the login screen.
export const DEFAULT_URL = process.env.EXPO_PUBLIC_API_URL || 'https://livelocator.xigmatech.com';

let baseUrl = DEFAULT_URL;
let token = null;

export const getBaseUrl = () => baseUrl;
export async function loadSession() {
  baseUrl = (await SecureStore.getItemAsync('apiUrl')) || DEFAULT_URL;
  token = await SecureStore.getItemAsync('token');
  return token;
}
export async function setBaseUrl(url) {
  baseUrl = url.trim().replace(/\/+$/, '');
  await SecureStore.setItemAsync('apiUrl', baseUrl);
}
export async function setToken(t) {
  token = t;
  if (t) await SecureStore.setItemAsync('token', t);
  else await SecureStore.deleteItemAsync('token');
}
export const getToken = () => token;

export async function api(method, path, body, overrideToken) {
  const t = overrideToken ?? token;
  let res;
  try {
    res = await fetch(baseUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Cannot reach server at ${baseUrl}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || `Request failed (${res.status})`);
    e.status = res.status;
    throw e;
  }
  return data;
}
