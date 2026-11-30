const getCharacterWidth = (character) => {
  const codePoint = character.codePointAt(0);
  if (
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    codePoint === 0x2329 ||
    codePoint === 0x232a ||
    (codePoint >= 0x2e80 && codePoint <= 0xa4cf && codePoint !== 0x303f) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe10 && codePoint <= 0xfe19) ||
    (codePoint >= 0xfe30 && codePoint <= 0xfe6f) ||
    (codePoint >= 0xff00 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) ||
    (codePoint >= 0x1f300 && codePoint <= 0x1faff) ||
    (codePoint >= 0x20000 && codePoint <= 0x3fffd)
  ) {
    return 2;
  }
  return 1;
};

const getTextWidth = (text) =>
  Array.from(String(text)).reduce(
    (width, character) => width + getCharacterWidth(character),
    0,
  );

const getTerminalSize = (output = process.stdout) => ({
  columns: Number.isInteger(output.columns) ? Math.max(1, output.columns) : 1,
  rows: Number.isInteger(output.rows) ? Math.max(1, output.rows) : 1,
});

const fitText = (text, width) => {
  let visibleText = "";
  let visibleWidth = 0;
  for (const character of String(text)) {
    const characterWidth = getCharacterWidth(character);
    if (visibleWidth + characterWidth > Math.max(0, width)) {
      break;
    }
    visibleText += character;
    visibleWidth += characterWidth;
  }
  return visibleText;
};

const padText = (text, width) => {
  const visibleText = fitText(text, width);
  return `${visibleText}${" ".repeat(Math.max(0, width - getTextWidth(visibleText)))}`;
};

const centeredColumn = (text, width) =>
  Math.max(1, Math.floor((width - getTextWidth(text)) / 2) + 1);

module.exports = {
  centeredColumn,
  fitText,
  getTerminalSize,
  getTextWidth,
  padText,
};
