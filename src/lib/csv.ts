const FORMULA_TRIGGER_REGEX = /^[\s\u00A0]*[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell safely and neutralizes spreadsheet formula injection
 * (=, +, -, @, leading tab/CR) before RFC-4180 quoting.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA_TRIGGER_REGEX.test(raw) ? `'${raw}` : raw;

  if (
    safe.includes(",") ||
    safe.includes('"') ||
    safe.includes("\n") ||
    safe.includes("\r") ||
    safe.startsWith("'")
  ) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a UTF-8 CSV string with formula-injection protection.
 * Safe for use in both Next.js Route Handlers (server) and browser downloads.
 */
export function buildCSV<T extends Record<string, unknown>>(
  data: T[],
  columns?: Array<{ key: keyof T & string; header?: string }>
): string {
  if (data.length === 0) {
    if (!columns || columns.length === 0) return "";
    return columns.map((c) => escapeCsvCell(c.header ?? c.key)).join(",");
  }

  const resolvedCols =
    columns && columns.length > 0
      ? columns.map((c) => ({ key: c.key, header: c.header ?? c.key }))
      : Object.keys(data[0]).map((key) => ({ key, header: key }));

  const headerRow = resolvedCols.map((c) => escapeCsvCell(c.header)).join(",");
  const rows = data.map((row) =>
    resolvedCols.map((c) => escapeCsvCell(row[c.key])).join(",")
  );

  return [headerRow, ...rows].join("\n");
}

/**
 * Convert an array of objects to CSV string and trigger a browser download.
 * Uses native Blob — no external dependencies.
 */
export function downloadCSV<T extends Record<string, unknown>>(
  data: T[],
  filename: string
): void {
  if (data.length === 0) return;

  const csvContent = buildCSV(data);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
