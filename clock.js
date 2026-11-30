const { fitText, getTextWidth } = require("./terminal_layout");

const timeZoneOptions = [
  { value: "local", label: "Local" },
  { value: "UTC", label: "UTC" },
  { value: "America/New_York", label: "New York" },
  { value: "Europe/London", label: "London" },
  { value: "Asia/Tokyo", label: "Tokyo" },
];

const localeOptions = [
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "fr-FR", label: "French" },
  { value: "de-DE", label: "German" },
  { value: "ja-JP", label: "Japanese" },
];

const dateDisplayOptions = [
  { value: "date", label: "Full date" },
  { value: "weekday", label: "Weekday only" },
  { value: "calendar", label: "Calendar" },
];

const formatterCache = new Map();

const getTimeZoneOptions = (timeZone) =>
  timeZone === "local" ? {} : { timeZone };

const getFormatter = (locale, options) => {
  const cacheKey = `${locale}:${JSON.stringify(options)}`;
  let formatter = formatterCache.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(cacheKey, formatter);
  }
  return formatter;
};

const formatClock = (
  date,
  { locale, timeZone, use24HourTime, showSeconds },
) => {
  const parts = getFormatter(locale, {
    ...getTimeZoneOptions(timeZone),
    hour: "2-digit",
    minute: "2-digit",
    ...(showSeconds ? { second: "2-digit" } : {}),
    hourCycle: use24HourTime ? "h23" : "h12",
    numberingSystem: "latn",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => ["hour", "minute", "second", "dayPeriod"].includes(part.type))
      .map((part) => [part.type, part.value]),
  );
  const timeParts = [values.hour, values.minute];
  if (showSeconds) {
    timeParts.push(values.second);
  }

  return {
    time: timeParts.join(":"),
    dayPeriod: values.dayPeriod || "",
  };
};

const formatCalendar = (date, locale, timeZone) => {
  const dateParts = getFormatter("en-US", {
    ...getTimeZoneOptions(timeZone),
    year: "numeric",
    month: "numeric",
    day: "numeric",
    numberingSystem: "latn",
  }).formatToParts(date);
  const values = Object.fromEntries(
    dateParts
      .filter((part) => ["year", "month", "day"].includes(part.type))
      .map((part) => [part.type, Number(part.value)]),
  );
  const firstDay = new Date(Date.UTC(values.year, values.month - 1, 1));
  const daysInMonth = new Date(
    Date.UTC(values.year, values.month, 0),
  ).getUTCDate();
  const title = getFormatter(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(firstDay);
  const weekdayFormatter = getFormatter(locale, {
    weekday: "short",
    timeZone: "UTC",
  });
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const weekday = weekdayFormatter.format(
      new Date(Date.UTC(2023, 0, 1 + index)),
    );
    const visibleWeekday = fitText(weekday, 3);
    return `${visibleWeekday}${" ".repeat(3 - getTextWidth(visibleWeekday))}`;
  });
  const cells = Array(42).fill("   ");

  for (let day = 1; day <= daysInMonth; day++) {
    const cellIndex = firstDay.getUTCDay() + day - 1;
    cells[cellIndex] = `${String(day).padStart(2, " ")} `;
  }

  const weekCount = Math.ceil((firstDay.getUTCDay() + daysInMonth) / 7);
  const weeks = Array.from({ length: weekCount }, (_, index) =>
    cells.slice(index * 7, index * 7 + 7).join("").trimEnd(),
  );

  return [title, weekdays.join(""), ...weeks];
};

const formatDateDisplay = (date, { locale, timeZone, mode }) => {
  if (mode === "calendar") {
    return formatCalendar(date, locale, timeZone);
  }

  const options = {
    ...getTimeZoneOptions(timeZone),
    weekday: "long",
    ...(mode === "date" ? { month: "long", day: "numeric" } : {}),
  };
  return [getFormatter(locale, options).format(date)];
};

const getClockWidth = (time, digitWidth = 4) =>
  [...time].reduce(
    (width, character) =>
      width + (character === ":" ? 2 : digitWidth + 1),
    -1,
  );

module.exports = {
  dateDisplayOptions,
  formatClock,
  formatDateDisplay,
  getClockWidth,
  localeOptions,
  timeZoneOptions,
};

