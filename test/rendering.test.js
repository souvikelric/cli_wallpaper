const assert = require("node:assert/strict");
const { renderCompactDigit } = require("../digits");
const { renderMenu } = require("../menu");
const { createWallpaperImageLoader } = require("../image_renderer");
const {
  formatClock,
  formatDateDisplay,
  getClockWidth,
} = require("../clock");
const {
  fitText,
  getTerminalSize,
  getTextWidth,
  padText,
} = require("../terminal_layout");

const createTerminal = (columns, rows) => {
  const chunks = [];
  return {
    columns,
    rows,
    chunks,
    write(chunk) {
      chunks.push(String(chunk));
      return true;
    },
  };
};

assert.deepEqual(getTerminalSize({ columns: 0, rows: undefined }), {
  columns: 1,
  rows: 1,
});
assert.equal(fitText("abcdef", 3), "abc");
assert.equal(fitText("時計", 2), "時");
assert.equal(getTextWidth("時"), 2);
assert.equal(getTextWidth(padText("午後", 5)), 5);
assert.equal(getClockWidth("00:11:57", 3), 27);

const compactDigitOutput = [];
const originalWrite = process.stdout.write;
try {
  process.stdout.write = (chunk) => {
    compactDigitOutput.push(String(chunk));
    return true;
  };
  renderCompactDigit(0, 2, 3);
} finally {
  process.stdout.write = originalWrite;
}
assert.equal(compactDigitOutput.length, 12);

const referenceDate = new Date("2025-01-02T13:04:05.000Z");
assert.deepEqual(
  formatClock(referenceDate, {
    locale: "en-US",
    timeZone: "UTC",
    use24HourTime: false,
    showSeconds: true,
  }),
  { time: "01:04:05", dayPeriod: "PM" },
);
assert.deepEqual(
  formatClock(referenceDate, {
    locale: "en-GB",
    timeZone: "UTC",
    use24HourTime: true,
    showSeconds: false,
  }),
  { time: "13:04", dayPeriod: "" },
);
assert.equal(
  formatClock(new Date("2025-01-02T00:00:00.000Z"), {
    locale: "en-US",
    timeZone: "UTC",
    use24HourTime: true,
    showSeconds: false,
  }).time,
  "00:00",
);
assert.equal(
  formatClock(referenceDate, {
    locale: "en-US",
    timeZone: "Asia/Tokyo",
    use24HourTime: true,
    showSeconds: true,
  }).time,
  "22:04:05",
);
assert.equal(
  formatDateDisplay(referenceDate, {
    locale: "fr-FR",
    timeZone: "UTC",
    mode: "weekday",
  })[0],
  "jeudi",
);
const calendar = formatDateDisplay(referenceDate, {
  locale: "en-US",
  timeZone: "UTC",
  mode: "calendar",
});
assert.equal(calendar[0], "January 2025");
assert.ok(calendar.length >= 6 && calendar.length <= 8);
const japaneseCalendar = formatDateDisplay(referenceDate, {
  locale: "ja-JP",
  timeZone: "UTC",
  mode: "calendar",
});
assert.equal(getTextWidth(japaneseCalendar[1]), 21);
const japaneseClock = formatClock(referenceDate, {
  locale: "ja-JP",
  timeZone: "UTC",
  use24HourTime: false,
  showSeconds: true,
});
assert.ok(getTextWidth(japaneseClock.dayPeriod) > japaneseClock.dayPeriod.length);

const verifyWallpaperLoads = async () => {
  const pending = new Map();
  const renderCalls = [];
  const loader = createWallpaperImageLoader((imagePath) => {
    renderCalls.push(imagePath);
    if (imagePath === "older.jpg" || imagePath === "newer.jpg") {
      return new Promise((resolve) => pending.set(imagePath, resolve));
    }
    return Promise.resolve("unexpected render");
  });
  const olderLoad = loader("older", "older.jpg", {});
  const newerLoad = loader("newer", "newer.jpg", {});

  await Promise.resolve();
  pending.get("newer.jpg")("newer image");
  assert.equal(await newerLoad, "newer image");
  pending.get("older.jpg")("older image");
  assert.equal(await olderLoad, "older image");

  const cachedImage = await loader("newer", "newer.jpg", {});
  assert.equal(cachedImage, "newer image");
  assert.equal(renderCalls.length, 2);

  let sharedResolve;
  let sharedRenders = 0;
  const sharedLoader = createWallpaperImageLoader(() => {
    sharedRenders += 1;
    return new Promise((resolve) => {
      sharedResolve = resolve;
    });
  });
  const firstSharedLoad = sharedLoader("same", "same.jpg", {});
  const secondSharedLoad = sharedLoader("same", "same.jpg", {});
  await Promise.resolve();
  assert.equal(sharedRenders, 1);
  sharedResolve("shared image");
  assert.deepEqual(
    await Promise.all([firstSharedLoad, secondSharedLoad]),
    ["shared image", "shared image"],
  );
  assert.equal(await sharedLoader("same", "same.jpg", {}), "shared image");
  assert.equal(sharedRenders, 1);
};

for (const [columns, rows] of [
  [80, 24],
  [80, 10],
  [20, 10],
  [15, 14],
  [8, 4],
  [1, 1],
]) {
  const terminal = createTerminal(columns, rows);
  renderMenu(0, { Wallpaper: "wallpaper with a long name" }, terminal);

  for (const chunk of terminal.chunks) {
    const cursor = /\x1b\[(\d+);(\d+)H/g;
    for (const match of chunk.matchAll(cursor)) {
      const row = Number(match[1]);
      const column = Number(match[2]);
      const visibleText = chunk
        .slice(match.index + match[0].length)
        .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");

      assert.ok(row >= 1 && row <= rows, `row ${row} outside ${rows} rows`);
      assert.ok(
        column >= 1 && column <= columns,
        `column ${column} outside ${columns} columns`,
      );
      assert.ok(
        getTextWidth(visibleText) <= columns - column + 1,
        `text exceeds ${columns} columns at column ${column}`,
      );
    }
  }

  if ((columns === 15 && rows === 14) || (columns === 8 && rows === 4)) {
    assert.ok(terminal.chunks.join("").includes("Terminal"));
  }
}

verifyWallpaperLoads()
  .then(() => console.log("Clock, rendering, and wallpaper race checks passed."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
