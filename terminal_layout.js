const getTerminalSize = (output = process.stdout) => ({
  columns: Number.isInteger(output.columns) ? Math.max(1, output.columns) : 1,
  rows: Number.isInteger(output.rows) ? Math.max(1, output.rows) : 1,
});

const fitText = (text, width) =>
  Array.from(String(text))
    .slice(0, Math.max(0, width))
    .join("");

const centeredColumn = (text, width) =>
  Math.max(1, Math.floor((width - Array.from(text).length) / 2) + 1);

module.exports = { getTerminalSize, fitText, centeredColumn };
