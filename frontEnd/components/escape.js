(function () {
  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function csvSafe(value) {
    let s = value == null ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    s = s.replace(/"/g, '""');
    return `"${s}"`;
  }

  window.escapeHtml = window.escapeHtml || escapeHtml;
  window.csvSafe = window.csvSafe || csvSafe;
})();
