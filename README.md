# CINEVERSE
1. Install Node 20+.
2. `cp .env.example .env`, then paste your TMDB "API Read Access Token" (themoviedb.org > Settings > API).
3. `npm install && npm run dev`, then open http://localhost:5173

Anime search (Jikan) needs no key. The token stays in the Vite server; a hosted build needs its own `/api/tmdb` proxy.
Login is a local profile lock, not real security: data lives unencrypted in this browser. Export backups.

## Sync across devices
Run `npm run share` on one computer. It stays the server: open http://localhost:5173 there, and the printed Network address on other devices (same Wi-Fi). Sign in with the same name and password.
- First sign in on the computer that already holds your library (at localhost, so the old data is found), so it uploads.
- Accounts live in `.data/sync.json`. Back it up.
- For access from anywhere, host on a Node server with a persistent disk and HTTPS. Static hosts cannot sync. Anyone who can reach the server can create a profile.
