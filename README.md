# LiveLocator – family location sharing (Android + iOS)

- `server/` – Node 22.5+ / Express / SQLite API (JWT auth)
- `mobile/` – Expo (React Native) app, one codebase for Android and iOS

## How permission works
1. Both people create accounts.
2. You enter their email → **request** sent.
3. They open **People** → **Allow**. Only then can you see them on your map.
4. They can **Revoke** or pause **Share my location** at any time. Sharing is one-directional; for mutual sharing, both request each other.

## Run it
```bash
cd server && npm install && npm start        # API on :4000
cd mobile && npm install && npx expo start   # scan QR with Expo Go
```
Set the server URL on the login screen (or `EXPO_PUBLIC_API_URL`):
- physical phone: `http://<your-PC-LAN-IP>:4000` (same Wi-Fi, allow port 4000 in Windows Firewall)
- Android emulator: `http://10.0.2.2:4000`; iOS simulator: `http://localhost:4000`

`cd server && npm test` runs the permission-flow test.

## Before real use
- **Background tracking** (app closed) doesn't work in Expo Go; build a dev/production app: `npx eas build -p android|ios`. iOS builds need an Apple Developer account ($99/yr); Google Play needs a $25 account.
- Android maps need a Google Maps API key in `mobile/app.json` (`android.config.googleMaps.apiKey`). iOS uses Apple Maps.
- Deploy the server over **HTTPS** (Render, Railway, Fly.io, VPS) and set `JWT_SECRET` and `PORT`. Mount the SQLite file on persistent storage.
- Store review needs a privacy policy and a clear location-use disclosure (the app already has one-way consent + revoke).
- Not included yet: push notifications, geofences/places, SOS button, location history, password reset.
