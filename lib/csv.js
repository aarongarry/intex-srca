/*
  CSV export helper for the staff exports (field entries, audit log, ...).

  Why the extra care with cell values:
  - Quotes, commas and line breaks are escaped so a note with a comma stays in one column.
  - Cells that start with = + - @ (or a tab/carriage return) get a leading apostrophe.
    Spreadsheet apps run those as formulas, so a field note typed as "=HYPERLINK(...)"
    could otherwise run on a staff member's computer when they open the export
    ("CSV injection"). The apostrophe makes Excel/Sheets show it as plain text.
*/
function cell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

// columns: [{ header: "Project", value: (row) => row.project }, ...]
function toCsv(columns, rows) {
  const lines = [columns.map((c) => cell(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => cell(c.value(row))).join(","));
  // CRLF line endings + a byte-order mark so Excel opens UTF-8 names (e.g. "Kukum") correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}

// Send a CSV as a download. no-store: exports contain contact details and shouldn't be cached.
function sendCsv(res, filename, csv) {
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  });
  res.send(csv);
}

module.exports = { toCsv, sendCsv };
