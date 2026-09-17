export const BUSINESS_TIME_ZONE = "Asia/Jakarta";

const businessDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const businessDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

export function toBusinessDate(value: Date): string {
  const parts = businessDateFormatter.formatToParts(value);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Business date could not be formatted.");
  }

  return `${year}-${month}-${day}`;
}

export function formatBusinessDateTime(value: Date): string {
  return businessDateTimeFormatter.format(value);
}
