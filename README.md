# cli-wallpaper

A small interactive terminal wallpaper that displays a live clock, date, colors, and a menu.

## Run locally

```bash
npm start
```

Or run it directly:

```bash
node terminal_basics.js
```

## Install globally

```bash
npm install --global cli-wallpaper
cli-wallpaper
```

## Controls

- `m`: open the menu
- `j` / `k`: move through menu items
- `Enter`: select a menu item; Wallpaper advances to the next image
- `Escape`: close the menu
- `t`: change the clock color
- `f`: toggle 12-hour and 24-hour time
- `s`: toggle seconds
- `q`: quit

Use the menu to cycle through Local, UTC, New York, London, and Tokyo time;
English (US/UK), French, German, and Japanese formats; and full-date,
weekday-only, or calendar displays. In 12-hour mode the clock includes the
localized AM/PM indicator. The multiple-clocks option adds a second timezone
clock to the status bar (UTC when the main clock is local, otherwise local
time). The calendar uses a Sunday-first week.

Wallpaper images are loaded from the `wallpapers` directory. PNG and JPEG files
are supported and are cycled in filename order.

The app requires an interactive terminal and works best in modern macOS Terminal, iTerm2, Windows Terminal, or other ANSI-compatible terminals.
The clock and menu adapt to small terminal windows. The clock uses a compact
digit layout when it fits, and falls back to plain text on very narrow screens;
enlarge the window to see the full clock or menu.
