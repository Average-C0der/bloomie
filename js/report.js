/* Bloomie doctor report: a plain text PDF written by hand (no library, no network). Pure, runs in Node for tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Report = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CP = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
  function enc(s) {
    let o = '';
    for (const ch of String(s)) {
      let c = CP[ch] !== undefined ? CP[ch] : ch.codePointAt(0);
      if (c > 255) c = 63;
      if (c === 40 || c === 41 || c === 92) o += '\\' + ch;
      else if (c < 32) o += ' ';
      else if (c > 126) o += '\\' + c.toString(8).padStart(3, '0');
      else o += String.fromCharCode(c);
    }
    return o;
  }
  /* A4 page, Helvetica and Helvetica-Bold, origin at the top left for convenience */
  function Pdf() {
    this.pages = [[]];
  }
  Pdf.prototype.addPage = function () { this.pages.push([]); };
  Pdf.prototype.text = function (x, y, s, o) {
    o = o || {};
    this.pages[this.pages.length - 1].push(`BT /${o.bold ? 'F2' : 'F1'} ${o.size || 11} Tf ${o.color || '0 0 0'} rg ${x} ${(842 - y).toFixed(1)} Td (${enc(s)}) Tj ET`);
  };
  Pdf.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    this.pages[this.pages.length - 1].push(`${o.color || '0.85 0.7 0.78'} RG ${o.w || 0.6} w ${x1} ${(842 - y1).toFixed(1)} m ${x2} ${(842 - y2).toFixed(1)} l S`);
  };
  Pdf.prototype.rect = function (x, y, w, h, color) {
    this.pages[this.pages.length - 1].push(`${color} rg ${x} ${(842 - y - h).toFixed(1)} ${w} ${h} re f`);
  };
  Pdf.prototype.output = function () {
    const objs = [], add = s => { objs.push(s); return objs.length; };
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add('PAGES');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    this.pages.forEach(p => {
      const body = p.join('\n'), c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${c} 0 R >>`));
    });
    objs[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n', offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
    const u8 = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
    return u8;
  };

  /* d: { name, range, rows:[{start,len,per,note}], stats:[[label,value]], symptoms:[[label,count]], notes:[[date,text]], extra:[[label,value]] }
     L: labels */
  function build(d, L) {
    const doc = new Pdf(); let y = 56;
    const PINK = '0.85 0.11 0.44', INK = '0.3 0.1 0.22', GREY = '0.45 0.3 0.38';
    const need = h => { if (y + h > 790) { doc.addPage(); y = 56; } };
    doc.rect(0, 0, 595, 18, '1 0.82 0.9');
    doc.text(48, y, L.title, { size: 20, bold: true, color: PINK }); y += 24;
    doc.text(48, y, [d.name, d.range].filter(Boolean).join('  ·  '), { size: 11, color: GREY }); y += 12;
    doc.line(48, y, 547, y); y += 22;
    doc.text(48, y, L.summary, { size: 13, bold: true, color: INK }); y += 18;
    d.stats.forEach(([a, b]) => { doc.text(54, y, a, { size: 11, color: GREY }); doc.text(260, y, String(b), { size: 11, bold: true, color: INK }); y += 16; });
    y += 10;
    if (d.rows.length) {
      need(60);
      doc.text(48, y, L.cycles, { size: 13, bold: true, color: INK }); y += 18;
      const head = () => { doc.text(54, y, L.colStart, { size: 10, bold: true, color: GREY }); doc.text(170, y, L.colLen, { size: 10, bold: true, color: GREY }); doc.text(250, y, L.colPer, { size: 10, bold: true, color: GREY }); doc.text(340, y, L.colNote, { size: 10, bold: true, color: GREY }); y += 4; doc.line(48, y, 547, y); y += 13; };
      head();
      d.rows.forEach(r => {
        if (y + 16 > 790) { doc.addPage(); y = 56; head(); }
        doc.text(54, y, r.start, { size: 11, color: INK }); doc.text(170, y, r.len == null ? '–' : String(r.len), { size: 11, color: INK });
        doc.text(250, y, r.per == null ? '–' : String(r.per), { size: 11, color: INK }); doc.text(340, y, r.note || '', { size: 10, color: GREY }); y += 15;
      });
      y += 10;
    }
    if (d.symptoms.length) {
      need(60);
      doc.text(48, y, L.symptoms, { size: 13, bold: true, color: INK }); y += 18;
      d.symptoms.forEach(([a, b]) => { need(16); doc.text(54, y, a, { size: 11, color: INK }); doc.text(260, y, L.days.replace('{n}', b), { size: 11, color: GREY }); y += 15; });
      y += 10;
    }
    if (d.extra && d.extra.length) {
      need(50);
      d.extra.forEach(([a, b]) => { need(16); doc.text(54, y, a, { size: 11, color: GREY }); doc.text(260, y, String(b), { size: 11, bold: true, color: INK }); y += 15; });
      y += 10;
    }
    if (d.notes && d.notes.length) {
      need(50);
      doc.text(48, y, L.notes, { size: 13, bold: true, color: INK }); y += 18;
      d.notes.forEach(([a, b]) => {
        const words = String(b).replace(/\s+/g, ' ').split(' '); let line = '', first = true;
        const flush = () => { need(15); if (first) { doc.text(54, y, a, { size: 10, bold: true, color: GREY }); first = false; } doc.text(130, y, line, { size: 10, color: INK }); y += 13; line = ''; };
        words.forEach(w => { if ((line + ' ' + w).length > 78) flush(); line = line ? line + ' ' + w : w; });
        if (line) flush(); y += 3;
      });
    }
    need(40); y = Math.max(y + 6, 770);
    doc.line(48, y - 12, 547, y - 12);
    doc.text(48, y, L.disclaimer, { size: 8.5, color: GREY });
    return doc.output();
  }
  return { Pdf, build, enc };
});
