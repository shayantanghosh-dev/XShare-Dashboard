
// Escape CSV fields and neutralize spreadsheet formula injection.
export function csvText(rows) {
  if (!rows.length) return "";

  const keys = Object.keys(rows[0]);

  const cell = value => {
    let text = String(value ?? "");

    const normalized = text.replace(
      new RegExp("^[\\s" +
        String.fromCharCode(0) + "-" +
        String.fromCharCode(31) + "]*"),
      ""
    );

    if (/^[=+@-]/.test(normalized) || /^[\t\r\n]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replaceAll('"', '""') + '"';
  };

  return [
    keys.map(cell).join(","),
    ...rows.map(row => keys.map(key => cell(row[key])).join(","))
  ].join("\r\n");
}

export function downloadCsv(rows, filename) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csvText(rows)], {
      type: "text/csv;charset=utf-8"
    })
  );

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
