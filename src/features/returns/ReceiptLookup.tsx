/**
 * Date formatting helper shared by the receipt picker, manager review table,
 * and settings drawer. Kept here for historical reasons — this file used to
 * export an inline ReceiptLookup component, since replaced by
 * ReceiptPickerModal. Move to src/utils/format.ts when there's another
 * caller that doesn't fit this folder.
 */

// Deterministic date formatting — match MoneyDisplay's no-Intl policy so the
// server and client renders produce identical strings (no hydration drift).
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** `"Today HH:MM"` if same calendar day, else `"MMM D, HH:MM"`. */
export function formatSaleDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (sameDay) return `Today ${time}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${time}`;
}
