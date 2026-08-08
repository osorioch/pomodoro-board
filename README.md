# Focus Board 🍅

A small, single-page Pomodoro timer combined with a kanban-style task board — no build step, no dependencies, just open it in a browser.

## Features

- **Pomodoro timer** with Work / Short Break / Long Break modes and a circular progress ring
- **Task board** with To Do / In Progress / Done columns and drag-and-drop
- **Focus a task** to pin it under the timer while you work on it
- **Configurable completion sound** (bell, chime, digital, or none) with a volume/mute control
- **Light/dark theme** toggle, defaulting to your OS preference
- **Session count** and browser notifications, persisted per day via `localStorage`

## Usage

Open [`index.html`](index.html) directly in a browser — everything runs client-side with no server or build step required.

## Files

- [`index.html`](index.html) — page structure
- [`style.css`](style.css) — theming and layout
- [`script.js`](script.js) — timer, task board, sound, and theme logic
