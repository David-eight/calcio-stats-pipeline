"use strict";
/* ===== pdfkit_app.js · PDF sul dispositivo (NB-27, riusabile per NB-26 «report giocatore») =====
   jsPDF in locale (jspdf.umd.min.js, caricato solo al primo export: niente CDN, funziona nell'APK).
   API: PDFK.load() -> Promise; const R = PDFK.create({title, sub}); R.h2(t); R.kv([[k, v], ...]); R.para(t, {size, color});
        R.table(cols [{h, w, a: "l"|"r"|"c"}], rows [[...]], {zebra, bold: rowIndex => bool}); R.space(mm); await PDFK.save(R, "nome.pdf") -> messaggio.
   Salvataggio: nell'APK il ponte nativo CalcioNative.savePdf (Download/CalcioStats + condividi); nel browser download normale. */
const PDFK = {
  _p: null,
  load() { if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(); if (PDFK._p) return PDFK._p;
    PDFK._p = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "jspdf.umd.min.js"; s.onload = () => window.jspdf ? res() : rej(new Error("jsPDF non caricato")); s.onerror = () => rej(new Error("jsPDF non trovato")); document.head.appendChild(s); });
    PDFK._p.catch(() => { PDFK._p = null; }); return PDFK._p; },
  // Helvetica standard = WinAnsi: sostituisce i caratteri che non ha
  clean(s) { return String(s == null ? "" : s).replace(/[\u2212\u2010\u2011]/g, "-").replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2026/g, "...").replace(/\u2248/g, "~").replace(/[\u2264]/g, "<=").replace(/[\u2265]/g, ">=").replace(/[\u2605\u2606]/g, "*")
    .replace(/[^\x00-\xFF\u20AC\u2013\u2014\u2022\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u201A\u201E\u2020\u2021\u2030\u2039\u203A\u2122]/g, "?"); },
  create(o) { o = o || {};
    const D = new window.jspdf.jsPDF({unit: "mm", format: "a4", orientation: o.landscape ? "landscape" : "portrait"});
    const W = D.internal.pageSize.getWidth(), H = D.internal.pageSize.getHeight(), M = o.margin || 12, C = PDFK.clean;
    const R = {doc: D, W, H, M, y: M, cw: W - 2 * M};
    const ink = () => D.setTextColor(20, 24, 31);
    R.need = h => { if (R.y + h > H - M - 6) { D.addPage(); R.y = M; return true; } return false; };
    R.space = h => { R.y += h; };
    R.title = (t, sub) => { D.setFont("helvetica", "bold"); D.setFontSize(17); ink(); D.text(C(t), M, R.y + 6); R.y += 9;
      if (sub) { D.setFont("helvetica", "normal"); D.setFontSize(9); D.setTextColor(90, 98, 110); D.text(C(sub), M, R.y + 3); R.y += 6; }
      D.setDrawColor(40, 90, 160); D.setLineWidth(0.6); D.line(M, R.y, W - M, R.y); R.y += 5; };
    R.h2 = (t, right) => { R.need(14); D.setFont("helvetica", "bold"); D.setFontSize(12); ink(); D.text(C(t), M, R.y + 4.5);
      if (right) { D.setFont("helvetica", "normal"); D.setFontSize(9); D.setTextColor(70, 78, 90); D.text(C(right), W - M, R.y + 4.5, {align: "right"}); } R.y += 8; };
    R.para = (t, op) => { op = op || {}; D.setFont("helvetica", op.bold ? "bold" : "normal"); D.setFontSize(op.size || 9); if (op.color) D.setTextColor(...op.color); else ink();
      const lines = D.splitTextToSize(C(t), R.cw); const lh = (op.size || 9) * 0.42; lines.forEach(l => { R.need(lh + 1); D.text(l, M, R.y + lh); R.y += lh; }); R.y += op.after != null ? op.after : 1.5; };
    R.kv = (pairs, cols) => { cols = cols || 2; const cw = R.cw / cols; D.setFontSize(9); let i = 0;
      while (i < pairs.length) { R.need(6); for (let c = 0; c < cols && i < pairs.length; c++, i++) { const [k, v] = pairs[i], x = M + c * cw;
        D.setFont("helvetica", "normal"); D.setTextColor(90, 98, 110); D.text(C(k), x, R.y + 4); const kw = D.getTextWidth(C(k)) + 2;
        D.setFont("helvetica", "bold"); ink(); D.text(D.splitTextToSize(C(v), cw - kw - 3)[0] || "", x + kw, R.y + 4); } R.y += 5.5; } R.y += 1; };
    R.table = (cols, rows, op) => { op = op || {}; const fs = op.size || 8.5, pad = 1.6, lh = fs * 0.4;
      const tw = cols.reduce((a, c) => a + c.w, 0), k = R.cw / tw; cols = cols.map(c => Object.assign({}, c, {w: c.w * k}));
      const head = () => { D.setFillColor(232, 237, 245); D.rect(M, R.y, R.cw, lh + 2 * pad, "F"); D.setFont("helvetica", "bold"); D.setFontSize(fs); D.setTextColor(30, 40, 60);
        let x = M; cols.forEach(c => { const tx = c.a === "r" ? x + c.w - pad : c.a === "c" ? x + c.w / 2 : x + pad; D.text(C(c.h), tx, R.y + pad + lh * 0.8, {align: c.a === "r" ? "right" : c.a === "c" ? "center" : "left"}); x += c.w; }); R.y += lh + 2 * pad; };
      R.need(2 * (lh + 2 * pad)); head();
      rows.forEach((row, ri) => { D.setFont("helvetica", op.bold && op.bold(ri) ? "bold" : "normal"); D.setFontSize(fs);
        const cells = row.map((v, ci) => D.splitTextToSize(C(v), cols[ci].w - 2 * pad).slice(0, op.maxLines || 2));
        const h = Math.max(...cells.map(c => c.length)) * lh + 2 * pad;
        if (R.need(h)) head(), D.setFont("helvetica", op.bold && op.bold(ri) ? "bold" : "normal"), D.setFontSize(fs);
        if (op.zebra !== false && ri % 2 === 1) { D.setFillColor(246, 248, 251); D.rect(M, R.y, R.cw, h, "F"); }
        ink(); let x = M; cells.forEach((ls, ci) => { const c = cols[ci]; ls.forEach((l, li) => { const tx = c.a === "r" ? x + c.w - pad : c.a === "c" ? x + c.w / 2 : x + pad; D.text(l, tx, R.y + pad + lh * 0.8 + li * lh, {align: c.a === "r" ? "right" : c.a === "c" ? "center" : "left"}); }); x += c.w; });
        D.setDrawColor(215, 220, 228); D.setLineWidth(0.2); D.line(M, R.y + h, W - M, R.y + h); R.y += h; });
      R.y += 3; };
    R.finish = foot => { const n = D.getNumberOfPages(); for (let i = 1; i <= n; i++) { D.setPage(i); D.setFont("helvetica", "normal"); D.setFontSize(7.5); D.setTextColor(120, 128, 140);
      D.text(C(foot || "Calcio Stats"), M, H - 7); D.text("Pagina " + i + " di " + n, W - M, H - 7, {align: "right"}); } return D; };
    if (o.title) R.title(o.title, o.sub);
    return R; },
  base64(R) { return R.doc.output("datauristring").split(",")[1]; },
  async save(R, name) { name = String(name || "documento.pdf").replace(/[^\w.\-]+/g, "_");
    if (window.CalcioNative && typeof window.CalcioNative.savePdf === "function") { const r = window.CalcioNative.savePdf(PDFK.base64(R), name); return String(r || "PDF salvato"); }
    R.doc.save(name); return "PDF scaricato: " + name; }
};
