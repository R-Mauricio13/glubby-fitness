/** A small .xlsx writer (from the RJ Program web app): an uncompressed zip of XML, no libraries. */

export type Cell = string | number | { date: number } | null;
/** `title`: bold and larger. `bold`. `head`: column names. `grid`: cells with borders, so blank ones can be filled in on paper. */
export type SheetRow = { cells: Cell[]; look?: 'title' | 'bold' | 'head' | 'grid' };
export type SheetData = { name: string; widths: number[]; rows: SheetRow[] };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';

const esc = (s: string) => s
  // Control characters: XML can’t hold them, and one would make Excel reject the file.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const column = (i: number): string => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/** Excel counts days from 1899-12-30, in local time. */
const serial = (t: number) => {
  const d = new Date(t);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + 25569;
};

// Positions in cellXfs below.
const STYLE = { plain: 0, title: 1, bold: 2, head: 3, grid: 4, date: 5, gridDate: 6 };
const BORDER = ['left', 'right', 'top', 'bottom'].map(s => `<${s} style="thin"><color rgb="FFBFBFBF"/></${s}>`).join('');
const STYLES = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font>`
  + '<font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFE7E9EC"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${BORDER}<diagonal/></border></borders>`
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>'
  // 14 = the short date format of whoever opens the file
  + '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>'
  + '<xf numFmtId="14" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>'
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function cellXml(v: Cell, ref: string, look: SheetRow['look']) {
  const s = v && typeof v === 'object' ? (look === 'grid' ? STYLE.gridDate : STYLE.date) : STYLE[look ?? 'plain'];
  if (v == null || v === '') return look === 'grid' || look === 'head' ? `<c r="${ref}" s="${s}"/>` : '';
  if (typeof v === 'string') return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  return `<c r="${ref}" s="${s}"><v>${typeof v === 'number' ? v : serial(v.date)}</v></c>`;
}

const sheetXml = ({ widths, rows }: SheetData) =>
  `${XML}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
  + `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
  + `<sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.cells.map((v, c) => cellXml(v, `${column(c)}${i + 1}`, r.look)).join('')}</row>`).join('')}</sheetData>`
  + '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';

/** Excel's tab rules: up to 31 characters, none of []:*?/\, no outer quotes, never "History", no two alike. */
export function tabNames(names: string[]) {
  const used = new Set(['history']);
  return names.map(raw => {
    const base = raw.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').slice(0, 31).trim() || 'Workout';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - ` (${n})`.length)} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** The workbook's bytes. Needs at least one sheet. */
export function buildXlsx(sheets: SheetData[]) {
  const names = tabNames(sheets.map(s => s.name));
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

/* ---------- zip ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: [name: string, text: string][]) {
  const enc = new TextEncoder(), now = new Date();
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const body: Uint8Array[] = [], index: Uint8Array[] = [];
  const size = (parts: Uint8Array[]) => parts.reduce((n, p) => n + p.length, 0);
  // Little-endian header: [value, bytes] pairs.
  const header = (fields: [number, 2 | 4][]) => {
    const v = new DataView(new ArrayBuffer(fields.reduce((n, [, b]) => n + b, 0)));
    let at = 0;
    for (const [x, b] of fields) { if (b === 4) v.setUint32(at, x, true); else v.setUint16(at, x, true); at += b; }
    return new Uint8Array(v.buffer);
  };
  for (const [name, text] of files) {
    const n = enc.encode(name), data = enc.encode(text), offset = size(body);
    // version, UTF-8 names, stored, time, date, checksum, sizes, name length, no extras
    const common: [number, 2 | 4][] = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [date, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]];
    body.push(header([[0x04034b50, 4], ...common]), n, data);
    index.push(header([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), n);
  }
  const end = header([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size(index), 4], [size(body), 4], [0, 2]]);
  const parts = [...body, ...index, end], out = new Uint8Array(size(parts));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
