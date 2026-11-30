const {
  centeredColumn,
  fitText,
  getTerminalSize,
  padText,
} = require("./terminal_layout");

const menuItems = [
  "Wallpaper",
  "No wallpaper",
  "Theme",
  "Time format",
  "Seconds",
  "Timezone",
  "Locale",
  "Multiple clocks",
  "Date display",
  "Close",
];

const menuTitle = [
  "█   █ █████ █   █ █   █",
  "██ ██ █     ██  █ █   █",
  "█ █ █ ████  █ █ █ █   █",
  "█   █ █     █  ██ █   █",
  "█   █ █████ █   █ ████ ",
];

const moveSelection = (selectedIndex, direction) => {
  const nextIndex = selectedIndex + direction;

  if (nextIndex < 0) {
    return menuItems.length - 1;
  }

  if (nextIndex >= menuItems.length) {
    return 0;
  }

  return nextIndex;
};

const renderMenu = (selectedIndex, details = {}, output = process.stdout) => {
  const { columns, rows } = getTerminalSize(output);
  const width = Math.min(48, columns);
  const fullTitleHeight = menuTitle.length + menuItems.length + 4;
  const titleLines =
    columns >= 23 && rows >= fullTitleHeight ? menuTitle : ["Menu"];
  const height = titleLines.length + menuItems.length + 4;
  const top = Math.max(1, Math.floor((rows - height) / 2) + 1);
  const left = Math.max(1, Math.floor((columns - width) / 2) + 1);
  const reset = "\x1b[0m";
  const purple = "\x1b[95m";
  const horizontalLine = "─".repeat(width);
  const drawRow = (row, text, color = "") => {
    const paddedText = padText(text, width);
    output.write(`\x1b[${row};${left}H${color}${paddedText}${reset}`);
  };

  output.write("\x1b[2J\x1b[H");

  if (rows < height || columns < 18) {
    ["Terminal too small", "Resize to view menu"].slice(0, rows).forEach(
      (line, index) => {
        const visibleLine = fitText(line, columns);
        output.write(
          `\x1b[${index + 1};${centeredColumn(visibleLine, columns)}H${visibleLine}`,
        );
      },
    );
    return;
  }

  titleLines.forEach((line, index) => {
    const visibleLine = fitText(line, columns);
    output.write(
      `\x1b[${top + index};${centeredColumn(visibleLine, columns)}H${purple}${visibleLine}${reset}`,
    );
  });

  const panelTop = top + titleLines.length + 1;
  drawRow(panelTop, horizontalLine, purple);

  menuItems.forEach((item, index) => {
    const marker = index === selectedIndex ? ">" : " ";
    const value = details[item] ? `: ${details[item]}` : "";
    const text = `  ${marker} ${item}${value}`;
    drawRow(
      panelTop + 1 + index,
      text,
      index === selectedIndex ? purple : "",
    );
  });

  drawRow(panelTop + 1 + menuItems.length, horizontalLine, purple);
  drawRow(
    panelTop + 2 + menuItems.length,
    "  j/k: move    Enter: select    Esc: close",
  );
};

module.exports = { menuItems, moveSelection, renderMenu };
