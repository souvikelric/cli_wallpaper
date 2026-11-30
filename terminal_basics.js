#!/usr/bin/env node

const { renderDigit } = require("./digits");
const os = require("node:os");
const {
  ansiColors,
  terminalSetup,
  terminalRestore,
} = require("./ansi_constants");
const { menuItems, moveSelection, renderMenu } = require("./menu");
const { loadWallpaper, renderWallpaper } = require("./image_renderer");
const {
  centeredColumn,
  fitText,
  getTerminalSize,
} = require("./terminal_layout");

const bottomStatusBar = (text) => {
  const { columns, rows } = getTerminalSize();

  const { background } = ansiColors[clockColorIndex];
  const textColor = "\x1b[30m";
  const resetColor = "\x1b[0m";

  const paddedText = fitText(` ${text}`, columns).padEnd(columns, " ");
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
let menuOpen = false;
let selectedMenuItem = 0;
let wallpaper = "";
let wallpaperIndex = 0;
let wallpaperName = "";
let wallpaperColumns = 0;
let wallpaperRows = 0;
let shuttingDown = false;
let wallpaperRequestId = 0;

const formatTime = () => {
  const now = new Date();
  let hours = now.getHours();

  if (!use24HourTime) {
    hours = hours % 12 || 12;
  }

  const formattedHours = String(hours).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");

  return `${formattedHours}:${minutes}:${seconds}`;
};

const formatDate = () =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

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

const getClockWidth = (time) =>
  [...time].reduce(
    (width, character) => width + (character === ":" ? 2 : 5),
    -1,
  );

const renderClock = () => {
  const time = formatTime();
  const digitWidth = 4;
  const separatorWidth = 1;
  const gapWidth = 1;
  const color = ansiColors[clockColorIndex].clock;
  const clockWidth = getClockWidth(time);
  const { columns } = getTerminalSize();
  const startColumn = centeredColumn(" ".repeat(clockWidth), columns);

  for (let row = 0; row < 5; row++) {
    writeAt(clockTopRow + row, startColumn, " ".repeat(clockWidth));
  }

  let column = startColumn;
  for (const character of time) {
    if (character === ":") {
      writeAt(clockTopRow + 1, column, `${color}·\x1b[0m`);
      writeAt(clockTopRow + 3, column, `${color}·\x1b[0m`);
      column += separatorWidth + gapWidth;
    } else {
      renderDigit(Number(character), clockTopRow, column, color);
      column += digitWidth + gapWidth;
    }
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

  const time = formatTime();
  const fullClockWidth = getClockWidth(time);
  if (columns < fullClockWidth || rows < 11) {
    const contentRows = Math.max(1, rows - (rows > 1 ? 1 : 0));
    const timeRow = Math.floor((contentRows - 1) / 2) + 1;
    writeCenteredText(timeRow, time);
    if (rows >= 3) {
      writeCenteredText(Math.min(contentRows, timeRow + 1), formatDate());
    }
    if (rows > 1) {
      bottomStatusBar("Resize for full clock | m: menu | q: exit");
    }
    return;
  }

  const clockHeight = 5;
  clockTopRow = Math.min(
    Math.max(3, Math.floor((rows - clockHeight) / 2) + 1),
    rows - 8,
  );
  const greeting = "Time to Code!";
  writeCenteredText(clockTopRow - 2, greeting);
  renderClock();

  const date = formatDate();
  writeCenteredText(clockTopRow + 6, date);
  const memoryText = `Memory: ${getMemoryUsage()}`;
  writeCenteredText(clockTopRow + 7, memoryText);

  bottomStatusBar(
    ` m: menu | t: color | f: ${use24HourTime ? "12-hour" : "24-hour"} time | q: exit`,
  );
};

const renderMenuView = () => {
  renderMenu(selectedMenuItem, {
    Wallpaper: wallpaperName || "not selected",
    "No wallpaper": wallpaper ? "off" : "on",
    Theme: `color ${clockColorIndex + 1}`,
    "Time format": use24HourTime ? "24-hour" : "12-hour",
  });
};

const updateTimer = () => {
  if (!menuOpen) {
    renderHome();
  }
};

const refreshWallpaper = async (nextIndex = wallpaperIndex) => {
  const requestId = ++wallpaperRequestId;
  const loadedWallpaper = await loadWallpaper(nextIndex);
  if (shuttingDown || requestId !== wallpaperRequestId) {
    return;
  }

  wallpaper = loadedWallpaper.image;
  wallpaperIndex = loadedWallpaper.index;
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
        refreshWallpaper(wallpaperIndex + 1).catch((error) => {
          console.error("Unable to change wallpaper:", error.message);
        });
        return;
      } else if (menuItems[selectedMenuItem] === "No wallpaper") {
        wallpaper = "";
        wallpaperName = "No wallpaper";
      } else if (menuItems[selectedMenuItem] === "Theme") {
        clockColorIndex = (clockColorIndex + 1) % ansiColors.length;
      } else if (menuItems[selectedMenuItem] === "Time format") {
        use24HourTime = !use24HourTime;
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
  } else if (input === "\u0003" || input === "q") {
    cleanup(input === "\u0003" ? 130 : 0);
  }
});
