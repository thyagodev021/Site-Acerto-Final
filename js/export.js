// ============================================================
// EXPORTAÇÃO: PDF e Excel (.xlsx) gerados no próprio navegador, sem bibliotecas externas.
// - PDF: texto com fontes padrão (Helvetica), com títulos, tabelas e número de página.
// - XLSX: planilha real (formato Office Open XML) compactada em ZIP sem compressão.
// ============================================================

// ---------- Texto para PDF (codificação WinAnsi / Latin-1 + caracteres comuns) ----------
const PDF_CHARMAP = { '’': '\x92', '‘': '\x91', '“': '\x93', '”': '\x94', '–': '\x96', '—': '\x97', '€': '\x80', '•': '\x95', '…': '\x85' };
function pdfText(s) {
  let out = '';
  for (const ch of String(s ?? '')) {
    const c = ch.charCodeAt(0);
    if (PDF_CHARMAP[ch]) out += PDF_CHARMAP[ch];
    else if (c >= 32 && c <= 126) out += ch;
    else if (c >= 160 && c <= 255) out += ch;
    else if (c === 9) out += ' ';
    else out += '?';
  }
  return out.replace(/[\\()]/g, m => '\\' + m);
}

// Monta um PDF a partir de blocos: title, sub, kv, h, p, table, space
function buildPdf(doc) {
  const W = 595, H = 842, M = 50, LH = 14;
  const pages = [];
  let ops = [], y = 0;
  const newPage = () => { ops = []; pages.push(ops); y = M; };
  const ensure = h => { if (y + h > H - M) newPage(); };
  const put = (x, yy, size, bold, txt) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${(H - yy).toFixed(1)} Td (${pdfText(txt)}) Tj ET`);
  const rule = () => ops.push(`0.8 0.8 0.8 RG ${M} ${(H - y + 4).toFixed(1)} m ${W - M} ${(H - y + 4).toFixed(1)} l S`);
  const maxChars = (w, size) => Math.max(3, Math.floor(w / (size * 0.52)));
  const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; };
  newPage();
  (doc.blocks || []).forEach(b => {
    if (b.type === 'title') { ensure(34); put(M, y + 16, 18, true, b.text); y += 26; if (b.sub) { put(M, y + 10, 10, false, b.sub); y += 16; } rule(); y += 14; }
    else if (b.type === 'h') { ensure(30); y += 6; put(M, y + 12, 12, true, b.text); y += 20; }
    else if (b.type === 'p') { ensure(LH + 4); put(M, y + 10, 10, false, cut(b.text, maxChars(W - 2 * M, 10) * 2)); y += LH + 2; }
    else if (b.type === 'kv') {
      b.items.forEach(([k, v]) => { ensure(LH + 2); put(M, y + 10, 10, true, k + ':'); put(M + 150, y + 10, 10, false, cut(v, maxChars(W - 2 * M - 150, 10))); y += LH; });
      y += 6;
    } else if (b.type === 'table') {
      const widths = b.widths, total = widths.reduce((a, c) => a + c, 0), scale = (W - 2 * M) / total;
      const ws = widths.map(w => w * scale);
      const row = (cells, bold) => {
        ensure(LH + 4);
        let x = M;
        cells.forEach((c, i) => { put(x + 2, y + 10, 9, bold, cut(c, maxChars(ws[i] - 4, 9))); x += ws[i]; });
        y += LH;
      };
      row(b.head, true); rule(); y += 2;
      (b.rows.length ? b.rows : [[b.empty || 'Nenhum registro.']]).forEach(r => row(r, false));
      y += 8;
    } else if (b.type === 'space') { y += b.h || 10; }
  });
  // numeração de páginas
  const total = pages.length;
  pages.forEach((p, i) => p.push(`BT /F1 8 Tf ${W - M - 80} 28 Td (${pdfText(`Página ${i + 1} de ${total}`)}) Tj ET`));

  // objetos do PDF
  const objs = [];
  const add = s => { objs.push(s); return objs.length; };
  const catalog = add('');            // 1
  const pagesObj = add('');           // 2
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  pages.forEach(p => {
    const content = p.join('\n');
    const cIdx = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const pIdx = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cIdx} 0 R >>`);
    kids.push(`${pIdx} 0 R`);
  });
  objs[catalog - 1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  // montagem com tabela xref (offsets em bytes; conteúdo é ASCII/Latin-1)
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(o => { out += String(o).padStart(10, '0') + ' 00000 n \n'; });
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Title (${pdfText(doc.title || 'Acerto')}) /Producer (Acerto) >> >>\nstartxref\n${xref}\n%%EOF`;
  return bytesFromBinary(out);
}
function bytesFromBinary(s) {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
  return u;
}

// ---------- XLSX (Office Open XML) ----------
const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

// ZIP sem compressão (método 0): cabeçalho local + diretório central
function zipFiles(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255];
  const u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  files.forEach(f => {
    const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
    const local = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
                   ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    parts.push(new Uint8Array(local), name, data);
    central.push({ name, crc, size: data.length, offset });
    offset += local.length + name.length + data.length;
  });
  let cdSize = 0;
  central.forEach(c => {
    const hdr = new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
                   ...u32(c.crc), ...u32(c.size), ...u32(c.size), ...u16(c.name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
                   ...u32(0), ...u32(c.offset)]);
    parts.push(hdr, c.name); cdSize += hdr.length + c.name.length;
  });
  parts.push(new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(cdSize), ...u32(offset), ...u16(0)]));
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total); let pos = 0;
  parts.forEach(p => { out.set(p, pos); pos += p.length; });
  return out;
}

const xmlEsc = s => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const colName = i => { let s = '', n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
function sheetXml(rows, widths) {
  const cols = widths ? '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
  const body = rows.map((r, ri) => {
    const cells = r.map((v, ci) => {
      const ref = colName(ci) + (ri + 1);
      if (v === null || v === undefined || v === '') return '';
      if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${ri + 1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${body}</sheetData></worksheet>`;
}
// sheets: [{ name, rows, widths }]
function buildXlsx(sheets) {
  const names = sheets.map((s, i) => s.name.replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Planilha' + (i + 1));
  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>' },
  ];
  sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows, s.widths) }));
  return zipFiles(files);
}

// ---------- Entrega do arquivo ----------
function downloadBytes(bytes, filename, mime) {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const PDF_MIME = 'application/pdf';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Compartilha o PDF pelo WhatsApp: no celular abre o menu de compartilhar (com o arquivo);
// no computador, baixa o PDF e abre a conversa com a mensagem (o WhatsApp Web não aceita anexo por link).
async function shareWhatsApp(pdfBytes, filename, text, digits55) {
  const file = new File([pdfBytes], filename, { type: PDF_MIME });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename, text }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  downloadBytes(pdfBytes, filename, PDF_MIME);
  const num = digits55 ? digits55 : '';
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(text + ' (anexe o PDF que foi baixado.)')}`, '_blank', 'noopener');
  return 'downloaded';
}
