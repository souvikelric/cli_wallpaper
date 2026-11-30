const assert = require("node:assert/strict");
const { renderMenu } = require("../menu");
const { fitText, getTerminalSize } = require("../terminal_layout");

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
assert.equal(fitText("時計", 1), "時");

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
        Array.from(visibleText).length <= columns - column + 1,
        `text exceeds ${columns} columns at column ${column}`,
      );
    }
  }

  if ((columns === 15 && rows === 14) || (columns === 8 && rows === 4)) {
    assert.ok(terminal.chunks.join("").includes("Terminal"));
  }
}

console.log("Rendering layout checks passed.");
