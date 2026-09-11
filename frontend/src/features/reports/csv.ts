/**
 * CSV export built entirely in the browser. `downloadTextFile` touches the DOM
 * and must only be called from an event handler.
 */

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
}

const NUMERIC = /^-?\d+(\.\d+)?$/;
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** Quotes a cell and neutralises spreadsheet formula injection (=, +, -, @ at the start of text). */
function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }

  let text = String(value);

  if (/^[=+\-@\t\r]/.test(text) && !NUMERIC.test(text)) {
    text = `'${text}`;
  }

  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const lines = [columns.map((column) => cell(column.header)).join(",")];

  for (const row of rows) {
    lines.push(columns.map((column) => cell(column.value(row))).join(","));
  }

  return lines.join("\r\n");
}

/** Saves text as a file via a temporary object URL (UTF-8 with a byte-order mark so Excel keeps ₱ and ñ). */
export function downloadTextFile(fileName: string, content: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([BYTE_ORDER_MARK, content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportFileName(slug: string, fiscalYear: number, runNumber: string, extension: "csv" | "pdf"): string {
  return `BRHMC-${slug}-FY${fiscalYear}-${runNumber}.${extension}`;
}
