const newYorkDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const newYorkZoneFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  timeZoneName: "short",
});

export function formatNewYorkDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Invalid time";

  const zone = newYorkZoneFormatter.formatToParts(date).find((part) => part.type === "timeZoneName")?.value;
  return `${newYorkDateFormatter.format(date)} ${zone ?? "ET"}(New York time)`;
}
