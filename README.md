# Işık Açık (Lights On)

A study timer for groups of friends. When you study, windows light up in your building, and your friends can see who is working, where and for how long.

**Try it:** https://isik-acik.kapalizarf.workers.dev (in Turkish)

<p>
  <img src="docs/timer.png" width="240" alt="Pomodoro timer with friends' buildings below">
  <img src="docs/group.png" width="240" alt="Study group showing who is working and where">
  <img src="docs/calendar.png" width="240" alt="Exam and homework calendar with Moodle connection">
</p>

*Screenshots use made-up names. The live app also has animal avatars, which are not in this repository.*

## Features

- Pomodoro, stopwatch and countdown, with adjustable lengths
- Sign-in with a nickname, plus groups joined with a code
- Shared status: studying, on a coffee or meal break, and where
- "Come study" calls, planned breaks and group chat
- Exam and homework calendar that can import due dates from a Moodle calendar link (`.edu.tr` addresses only)
- Daily goal, streaks, badges, and weekly to yearly reports
- Background sounds and notifications, installable on a phone

## Tech stack

| Part | Used |
| --- | --- |
| Server | Cloudflare Workers |
| Data and live updates | One Durable Object with SQLite and WebSockets |
| Notifications | Web Push, with signing and encryption written on the Web Crypto API |
| Front end | HTML, CSS and JavaScript, no framework |
| Build | esbuild |

## Run it locally

You need Node.js 22 or newer.

```bash
npm ci
npm run dev
```

It works without the avatar images and shows a simple shape instead. No secrets are needed: the server creates its own notification key on first use and keeps it in its own storage.

## Code guide

| File | Purpose |
| --- | --- |
| `src/worker.js` | accounts, groups, timers, chat, Moodle import, reports, notifications |
| `src/app.js`, `src/style.css` | the page and its animations |
| `src/avatar.js` | avatar accessories |
| `build.mjs` | build script |

More detailed notes in Turkish are in [docs/gelistirme-notlari.md](docs/gelistirme-notlari.md).

## How it was built

I designed this app and built it with AI assistance (Claude), to use with my friends while studying. I chose the idea, the features and the look, and decided what to change. The AI wrote much of the code.

## Status

This project is still being developed.
