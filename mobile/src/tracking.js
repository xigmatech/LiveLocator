import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Battery from 'expo-battery';
import * as SecureStore from 'expo-secure-store';
import { DEFAULT_URL } from './api';

const TASK = 'livelocator-background-location';

// Background task: runs while the app is closed. Reads credentials straight from secure storage.
TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const loc = data.locations[data.locations.length - 1];
  await pushLocation(loc);
});

export async function pushLocation(loc) {
  try {
    const [token, url] = await Promise.all([SecureStore.getItemAsync('token'), SecureStore.getItemAsync('apiUrl')]);
    if (!token) return;
    const battery = await Battery.getBatteryLevelAsync().catch(() => null);
    await fetch((url || DEFAULT_URL) + '/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        lat: loc.coords.latitude, lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? null, speed: loc.coords.speed ?? null,
        battery: battery != null && battery >= 0 ? battery : null,
      }),
    });
  } catch {}
}

/** Ask for permissions; returns 'background' | 'foreground' | 'denied'. */
export async function requestPermissions() {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  const bg = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: 'denied' }));
  return bg.status === 'granted' ? 'background' : 'foreground';
}

export async function startTracking() {
  const mode = await requestPermissions();
  if (mode === 'denied') return mode;
  if (mode === 'background') {
    if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) {
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 30_000,
        distanceInterval: 25,
        pausesUpdatesAutomatically: true,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'LiveLocator is sharing your location',
          notificationBody: 'Approved family members can see where you are.',
        },
      });
    }
  }
  return mode;
}

export async function stopTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

/** Foreground watcher used while the app is open (works in Expo Go too). */
export async function watchForeground(onLoc) {
  return Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 10 },
    (loc) => { onLoc(loc); pushLocation(loc); }
  );
}
