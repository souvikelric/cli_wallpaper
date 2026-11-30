#!/usr/bin/env node

const { renderCompactDigit, renderDigit } = require("./digits");
const os = require("node:os");
const {
  ansiColors,
  terminalSetup,
  terminalRestore,
} = require("./ansi_constants");
const { menuItems, moveSelection, renderMenu } = require("./menu");
const { loadWallpaper, renderWallpaper } = require("./image_renderer");
const {
  dateDisplayOptions,
  formatClock,
  formatDateDisplay,
  getClockWidth,
  localeOptions,
  timeZoneOptions,
} = require("./clock");
const {
  centeredColumn,
  fitText,
  getTerminalSize,
  getTextWidth,
  padText,
} = require("./terminal_layout");

const bottomStatusBar = (text) => {
  const { columns, rows } = getTerminalSize();

  const { background } = ansiColors[clockColorIndex];
  const textColor = "\x1b[30m";
  const resetColor = "\x1b[0m";

  const paddedText = padText(` ${text}`, columns);
  const coloredText = `${background}${textColor}${paddedText}${resetColor}`;

  process.stdout.write(`\x1b[${rows};1H\x1b[2K`);
  process.stdout.write(`\x1b[${rows};1H${coloredText}`);
};

const getMemoryUsage = () => {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  const usedPercent = ((used / total) * 100).toFixed(2);

  const totalGB = (total / 1024 ** 3).toFixed(2);
  const usedGB = (used / 1024 ** 3).toFixed(2);

  return `${usedGB}GB / ${totalGB}GB (${usedPercent}%)`;
};

let timer;
let resizeTimer;
let clockTopRow;
let clockColorIndex = 0;
let use24HourTime = true;
let showSeconds = true;
let timeZoneIndex = 0;
let localeIndex = 0;
let dateDisplayIndex = 0;
let multipleClocks = false;
let menuOpen = false;
let selectedMenuItem = 0;
let wallpaper = "";
let wallpaperIndex = 0;
let wallpaperName = "";
let wallpaperColumns = 0;
let wallpaperRows = 0;
let shuttingDown = false;
let wallpaperRequestId = 0;
let requestedWallpaperIndex = 0;

const getClockDisplay = (date, timeZone = timeZoneOptions[timeZoneIndex].value) =>
  formatClock(date, {
    locale: localeOptions[localeIndex].value,
    timeZone,
    use24HourTime,
    showSeconds,
  });

const getClockText = ({ time, dayPeriod }) =>
  `${time}${dayPeriod ? ` ${dayPeriod}` : ""}`;

const getStatusBarText = (date, compact = false) => {
  const controls = `m: menu | t: theme | f: format | s:${showSeconds ? "on" : "off"} | q: quit`;
  const resizeHint = compact ? "Resize | " : "";
  if (!multipleClocks) {
    return `${resizeHint}${controls}`;
  }

  const primaryTimeZone = timeZoneOptions[timeZoneIndex].value;
  const secondaryTimeZone = primaryTimeZone === "local" ? "UTC" : "local";
  const secondaryLabel =
    secondaryTimeZone === "local"
      ? "Local"
      : timeZoneOptions.find((option) => option.value === secondaryTimeZone).label;
  const secondaryClock = getClockDisplay(date, secondaryTimeZone);
  return `${resizeHint}${secondaryLabel} ${getClockText(secondaryClock)} | ${controls}`;
};

const cleanup = (exitCode = 0) => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  clearInterval(timer);
  clearTimeout(resizeTimer);

  try {
    if (process.stdin.isTTY && process.stdin.isRaw) {
      process.stdin.setRawMode(false);
    }
  } finally {
    process.stdin.pause();
    terminalRestore();
    process.exitCode = exitCode;
  }
};

const writeAt = (row, col, text) => {
  const { columns, rows } = getTerminalSize();
  if (row >= 1 && row <= rows && col >= 1 && col <= columns) {
    process.stdout.write(`\x1b[${row};${col}H${text}`);
  }
};

const writeCenteredText = (row, text) => {
  const { columns, rows } = getTerminalSize();
  if (row < 1 || row > rows) {
    return;
  }

  const visibleText = fitText(text, columns);
  writeAt(row, centeredColumn(visibleText, columns), visibleText);
};

const renderClock = ({ time, dayPeriod }, compact = false) => {
  const digitWidth = compact ? 3 : 4;
  const separatorWidth = 1;
  const gapWidth = 1;
  const color = ansiColors[clockColorIndex].clock;
  const clockWidth = getClockWidth(time, digitWidth);
  const dayPeriodWidth = getTextWidth(dayPeriod);
  const groupWidth = clockWidth + (dayPeriod ? dayPeriodWidth + 1 : 0);
  const { columns } = getTerminalSize();
  const startColumn = centeredColumn(" ".repeat(groupWidth), columns);

  for (let row = 0; row < 5; row++) {
    writeAt(clockTopRow + row, startColumn, " ".repeat(groupWidth));
  }

  let column = startColumn;
  for (const character of time) {
    if (character === ":") {
      writeAt(clockTopRow + 1, column, `${color}·\x1b[0m`);
      writeAt(clockTopRow + 3, column, `${color}·\x1b[0m`);
      column += separatorWidth + gapWidth;
    } else {
      const renderDigitAt = compact ? renderCompactDigit : renderDigit;
      renderDigitAt(Number(character), clockTopRow, column, color);
      column += digitWidth + gapWidth;
    }
  }

  if (dayPeriod) {
    writeAt(
      clockTopRow + 2,
      startColumn + clockWidth + 1,
      `${color}${dayPeriod}\x1b[0m`,
    );
  }
};

const renderHome = () => {
  const { columns, rows } = getTerminalSize();
  const wallpaperFits =
    wallpaper &&
    wallpaperColumns === columns &&
    wallpaperRows === Math.max(1, rows - 1);
  if (wallpaperFits) {
    renderWallpaper(wallpaper);
  } else {
    process.stdout.write("\x1b[2J\x1b[H");
  }

  const now = new Date();
  const clock = getClockDisplay(now);
  const clockText = getClockText(clock);
  const clockGroupWidth =
    getClockWidth(clock.time) +
    (clock.dayPeriod ? getTextWidth(clock.dayPeriod) + 1 : 0);
  const dateMode = dateDisplayOptions[dateDisplayIndex].value;
  const dateLines = formatDateDisplay(now, {
    locale: localeOptions[localeIndex].value,
    timeZone: timeZoneOptions[timeZoneIndex].value,
    mode: dateMode,
  });
  const minimumRows = 10 + dateLines.length;
  if (columns < clockGroupWidth || rows < minimumRows) {
    const compactClockWidth =
      getClockWidth(clock.time, 3) +
      (clock.dayPeriod ? getTextWidth(clock.dayPeriod) + 1 : 0);
    const canRenderCompactClock =
      columns >= compactClockWidth && rows >= 7;
    if (canRenderCompactClock) {
      clockTopRow = Math.floor((rows - 1 - 5) / 2) + 1;
      renderClock(clock, true);
      const compactDateMode = dateMode === "weekday" ? "weekday" : "date";
      const compactDate = formatDateDisplay(now, {
        locale: localeOptions[localeIndex].value,
        timeZone: timeZoneOptions[timeZoneIndex].value,
        mode: compactDateMode,
      })[0];
      writeCenteredText(clockTopRow + 5, compactDate);
    } else {
      const contentRows = Math.max(1, rows - (rows > 1 ? 1 : 0));
      const timeRow = Math.floor((contentRows - 1) / 2) + 1;
      writeCenteredText(timeRow, clockText);
      if (rows >= 3) {
        const compactDateMode = dateMode === "weekday" ? "weekday" : "date";
        const compactDate = formatDateDisplay(now, {
          locale: localeOptions[localeIndex].value,
          timeZone: timeZoneOptions[timeZoneIndex].value,
          mode: compactDateMode,
        })[0];
        writeCenteredText(Math.min(contentRows, timeRow + 1), compactDate);
      }
    }
    if (rows > 1) {
      bottomStatusBar(getStatusBarText(now, true));
    }
    return;
  }

  const clockHeight = 5;
  clockTopRow = Math.min(
    Math.max(3, Math.floor((rows - clockHeight) / 2) + 1),
    rows - 7 - dateLines.length,
  );
  const greeting = `Time to Code! - ${timeZoneOptions[timeZoneIndex].label}`;
  writeCenteredText(clockTopRow - 2, greeting);
  renderClock(clock);

  dateLines.forEach((line, index) => {
    writeCenteredText(clockTopRow + 6 + index, line);
  });
  const memoryText = `Memory: ${getMemoryUsage()}`;
  writeCenteredText(clockTopRow + 6 + dateLines.length, memoryText);

  bottomStatusBar(getStatusBarText(now));
};

const renderMenuView = () => {
  renderMenu(selectedMenuItem, {
    Wallpaper: wallpaperName || "not selected",
    "No wallpaper": wallpaper ? "off" : "on",
    Theme: `color ${clockColorIndex + 1}`,
    "Time format": use24HourTime ? "24-hour" : "12-hour",
    Seconds: showSeconds ? "on" : "off",
    Timezone: timeZoneOptions[timeZoneIndex].label,
    Locale: localeOptions[localeIndex].label,
    "Multiple clocks": multipleClocks ? "on" : "off",
    "Date display": dateDisplayOptions[dateDisplayIndex].label,
  });
};

const updateTimer = () => {
  if (!menuOpen) {
    renderHome();
  }
};

const refreshWallpaper = async (nextIndex = requestedWallpaperIndex) => {
  const requestId = ++wallpaperRequestId;
  requestedWallpaperIndex = nextIndex;
  let loadedWallpaper;
  try {
    loadedWallpaper = await loadWallpaper(nextIndex);
  } catch (error) {
    if (shuttingDown || requestId !== wallpaperRequestId) {
      return;
    }

    requestedWallpaperIndex = wallpaperIndex;
    throw error;
  }

  if (shuttingDown || requestId !== wallpaperRequestId) {
    return;
  }

  wallpaper = loadedWallpaper.image;
  wallpaperIndex = loadedWallpaper.index;
  requestedWallpaperIndex = loadedWallpaper.index;
  wallpaperName = loadedWallpaper.name;
  wallpaperColumns = loadedWallpaper.columns;
  wallpaperRows = loadedWallpaper.rows;
  if (menuOpen) {
    renderMenuView();
  } else {
    renderHome();
  }
};

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("cli-wallpaper must be run in an interactive terminal.");
  process.exit(1);
}

process.on("exit", cleanup);
for (const [signal, exitCode] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
  ["SIGHUP", 129],
  ["SIGQUIT", 131],
]) {
  process.once(signal, () => cleanup(exitCode));
}
process.on("uncaughtException", (error) => {
  cleanup(1);
  console.error("An error occurred:", error);
  process.exit(1);
});

process.stdin.setRawMode(true);
terminalSetup();

refreshWallpaper()
  .catch((error) => {
    if (!shuttingDown) {
      console.error("Unable to render wallpaper:", error.message);
      renderHome();
    }
  })
  .finally(() => {
    if (!shuttingDown) {
      timer = setInterval(updateTimer, 1000);
    }
  });

process.stdout.on("resize", () => {
  if (shuttingDown) {
    return;
  }

  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (shuttingDown) {
      return;
    }

    if (menuOpen) {
      renderMenuView();
      if (wallpaper) {
        refreshWallpaper().catch((error) => {
          if (!shuttingDown) {
            console.error("Unable to resize wallpaper:", error.message);
          }
        });
      }
      return;
    }

    if (!wallpaper && wallpaperName === "No wallpaper") {
      renderHome();
      return;
    }

    refreshWallpaper().catch((error) => {
      if (!shuttingDown) {
        console.error("Unable to resize wallpaper:", error.message);
      }
    });
  }, 100);
});

process.stdin.resume();

process.stdin.on("data", (key) => {
  if (shuttingDown) {
    return;
  }

  const input = key.toString();

  if (menuOpen) {
    if (input === "j") {
      selectedMenuItem = moveSelection(selectedMenuItem, 1);
      renderMenuView();
    } else if (input === "k") {
      selectedMenuItem = moveSelection(selectedMenuItem, -1);
      renderMenuView();
    } else if (input === "\r" || input === "\n") {
      if (menuItems[selectedMenuItem] === "Wallpaper") {
        refreshWallpaper(requestedWallpaperIndex + 1).catch((error) => {
          if (!shuttingDown) {
            console.error("Unable to change wallpaper:", error.message);
          }
        });
        return;
      } else if (menuItems[selectedMenuItem] === "No wallpaper") {
        wallpaperRequestId += 1;
        requestedWallpaperIndex = wallpaperIndex;
        wallpaper = "";
        wallpaperName = "No wallpaper";
      } else if (menuItems[selectedMenuItem] === "Theme") {
        clockColorIndex = (clockColorIndex + 1) % ansiColors.length;
      } else if (menuItems[selectedMenuItem] === "Time format") {
        use24HourTime = !use24HourTime;
      } else if (menuItems[selectedMenuItem] === "Seconds") {
        showSeconds = !showSeconds;
      } else if (menuItems[selectedMenuItem] === "Timezone") {
        timeZoneIndex = (timeZoneIndex + 1) % timeZoneOptions.length;
      } else if (menuItems[selectedMenuItem] === "Locale") {
        localeIndex = (localeIndex + 1) % localeOptions.length;
      } else if (menuItems[selectedMenuItem] === "Multiple clocks") {
        multipleClocks = !multipleClocks;
      } else if (menuItems[selectedMenuItem] === "Date display") {
        dateDisplayIndex = (dateDisplayIndex + 1) % dateDisplayOptions.length;
      } else {
        menuOpen = false;
      }
      renderMenuView();
    } else if (input === "\u001b" || input === "q") {
      menuOpen = false;
      renderHome();
    } else if (input === "\u0003") {
      cleanup(130);
    }
  } else if (input === "m") {
    menuOpen = true;
    renderMenuView();
  } else if (input === "t") {
    clockColorIndex = (clockColorIndex + 1) % ansiColors.length;
    renderHome();
  } else if (input === "f") {
    use24HourTime = !use24HourTime;
    renderHome();
  } else if (input === "s") {
    showSeconds = !showSeconds;
    renderHome();
  } else if (input === "\u0003" || input === "q") {
    cleanup(input === "\u0003" ? 130 : 0);
  }
});
