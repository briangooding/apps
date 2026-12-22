// A small Excel (.xlsx) writer: XML files in an uncompressed zip. No library, so there is no build step.
// Text is written as text, never as a formula, so nothing from the web can run inside Excel.

const SCALE = { thousand: 1, million: 2, billion: 3, trillion: 4 };
const FIGURE = /^(\()?\s*([-\u2212])?\s*(\$)?\s*([-\u2212])?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(%|x|thousand|million|billion|trillion)?\s*(\))?$/i;

// "$1.2 billion" or "(3.4%)" becomes a real number that still looks the same in Excel.
// Anything less clear, such as a range or a figure with words, stays as text.
export function figure(value) {
  const text = String(value ?? '').trim();
  const m = FIGURE.exec(text);
  if (!m || !m[1] !== !m[8]) return text;
  const [, paren, sign1, dollar, sign2, whole, fraction = '', unit = ''] = m;
  const u = unit.toLowerCase();
  const digits = whole.replace(/,/g, '') + fraction;
  if (digits.replace(/\D/g, '').length > 15) return text;
  const n = (paren || sign1 || sign2 ? -1 : 1) * Number(digits) * (u === '%' ? 0.01 : 1000 ** (SCALE[u] || 0));
  const places = fraction ? `.${'0'.repeat(fraction.length - 1)}` : '';
  let format = `${dollar ? '$' : ''}${whole.includes(',') || dollar || SCALE[u] ? '#,##0' : '0'}${places}`;
  if (SCALE[u]) format += `${','.repeat(SCALE[u])}" ${u}"`;
  if (u === '%') format += '%';
  if (u === 'x') format += '"x"';
  return { v: Number(n.toPrecision(15)), format };
}

const xml = (s) => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const column = (i) => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

function sheetNames(sheets) {
  const used = new Set();
  return sheets.map((s) => {
    const base = String(s.name).replace(/[[\]:*?/\\']/g, ' ').trim().slice(0, 31) || 'Sheet';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 28)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

// A sheet is { name, widths, rows, freeze }. A row is a list of cells, or { bold: [cells] } or { header: [cells] }.
// A cell is text, a number, { v, format } or { v, link }. `freeze` is the number of rows that stay on screen.
function sheetXml(sheet, styleOf) {
  const links = [];
  const rows = sheet.rows.map((row, r) => {
    const kind = row.header ? 1 : row.bold ? 2 : 0;
    const cells = (row.header || row.bold || row).map((cell, c) => {
      const o = cell && typeof cell === 'object' ? cell : { v: cell };
      const ref = `${column(c)}${r + 1}`;
      const web = /^https?:\/\//i.test(o.link || '') && o.link.length < 2000;
      if (web) links.push({ ref, url: o.link });
      if (o.v === '' || o.v == null) return kind === 1 ? `<c r="${ref}" s="1"/>` : '';
      if (typeof o.v === 'number' && Number.isFinite(o.v)) return `<c r="${ref}" s="${styleOf(o.format)}"><v>${o.v}</v></c>`;
      return `<c r="${ref}" s="${web ? 3 : kind}" t="inlineStr"><is><t xml:space="preserve">${xml(String(o.v).slice(0, 32000))}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${cells}</row>`;
  }).join('');
  const pane = sheet.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freeze}" topLeftCell="A${sheet.freeze + 1}" state="frozen"/></sheetView></sheetViews>` : '';
  const cols = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return {
    body: `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}">${pane}<cols>${cols}</cols><sheetData>${rows}</sheetData>`
      + `${sheet.filter ? `<autoFilter ref="${sheet.filter}"/>` : ''}`
      + `${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`,
    rels: links.length ? `${HEAD}<Relationships xmlns="${PKG}">${links.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/hyperlink" Target="${xml(l.url)}" TargetMode="External"/>`).join('')}</Relationships>` : '',
  };
}

// Styles 0 to 3 are fixed: text, header, bold, link. Each number format adds one more.
function stylesXml(formats) {
  const x = (numFmt, font, fill = 0) => `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`;
  const font = (extra = '') => `<font>${extra}<sz val="11"/><name val="Calibri"/></font>`;
  return `${HEAD}<styleSheet xmlns="${MAIN}">`
    + (formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`).join('')}</numFmts>` : '')
    + `<fonts count="3">${font()}${font('<b/>')}${font('<u/><color rgb="FF0563C1"/>')}</fonts>`
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EEF5"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>'
    + `<cellXfs count="${4 + formats.length}">${x(0, 0)}${x(0, 1, 2)}${x(0, 1)}${x(0, 2)}${formats.map((_, i) => x(164 + i, 0)).join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

export function workbook(sheets) {
  const formats = [];
  const styleOf = (format) => {
    if (!format) return 0;
    if (!formats.includes(format)) formats.push(format);
    return 4 + formats.indexOf(format);
  };
  const names = sheetNames(sheets);
  const built = sheets.map((s) => sheetXml(s, styleOf));
  const files = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${built.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}">${built.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${built.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', stylesXml(formats)],
    ...built.flatMap((s, i) => [[`xl/worksheets/sheet${i + 1}.xml`, s.body], ...(s.rels ? [[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, s.rels]] : [])]),
  ];
  return zip(files);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files) {
  const enc = new TextEncoder();
  const parts = []; const index = []; let offset = 0;
  const record = (fields, ...tail) => {
    const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
    const view = new DataView(out.buffer);
    let at = 0;
    for (const [size, value] of fields) { view[size === 4 ? 'setUint32' : 'setUint16'](at, value, true); at += size; }
    return [out, ...tail];
  };
  for (const [name, text] of files) {
    const path = enc.encode(name); const data = enc.encode(text); const crc = crc32(data);
    // Version 20, UTF-8 names, stored, dated 1 January 1980.
    const shared = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, data.length], [4, data.length], [2, path.length], [2, 0]];
    parts.push(...record([[4, 0x04034b50], ...shared], path, data));
    index.push(...record([[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]], path));
    offset += 30 + path.length + data.length;
  }
  const size = index.reduce((n, p) => n + p.length, 0);
  const all = [...parts, ...index, ...record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  all.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
  return out;
}
