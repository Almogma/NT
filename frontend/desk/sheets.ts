/** Reads and writes the files suppliers send: CSV, Excel, saved mails, and zipped chats. No library, so nothing outside sees them. */
export type Cell = string | number | null;

const text = new TextEncoder();
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array): number => (b.reduce((c, x) => crcTable[(c ^ x) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** A zip whose files are stored as they are. */
export function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let at = 0;
  const pack = (parts: [number, 2 | 4][]): Uint8Array => {
    const out = new DataView(new ArrayBuffer(parts.reduce((n, p) => n + p[1], 0)));
    let i = 0;
    for (const [value, size] of parts) (size === 2 ? out.setUint16(i, value, true) : out.setUint32(i, value, true), (i += size));
    return new Uint8Array(out.buffer);
  };
  for (const [name, content] of files) {
    const [n, body] = [text.encode(name), text.encode(content)];
    const common: [number, 2 | 4][] = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc(body), 4], [body.length, 4], [body.length, 4], [n.length, 2], [0, 2]];
    const head = pack([[0x04034b50, 4], ...common]);
    local.push(head, n, body);
    central.push(pack([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n);
    at += head.length + n.length + body.length;
  }
  const size = central.reduce((s, x) => s + x.length, 0);
  const all = [...local, ...central, pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of all) (out.set(x, i), (i += x.length));
  return out;
}

const MOST = 40_000_000; // A small file can unpack into a huge one.
export async function unzip(bytes: Uint8Array<ArrayBuffer>): Promise<Map<string, () => Promise<string>>> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Not a zip file");
  const files = new Map<string, () => Promise<string>>();
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
    const method = v.getUint16(at + 10, true);
    const size = v.getUint32(at + 20, true);
    const nameLength = v.getUint16(at + 28, true);
    const start = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    files.set(name, async () => {
      const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true);
      const raw = bytes.slice(from, from + size);
      if (method === 0) return new TextDecoder().decode(raw);
      if (method !== 8) throw new Error("This zip uses a method that is not supported");
      const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const decoder = new TextDecoder();
      let out = "";
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return out + decoder.decode();
        total += value.length;
        if (total > MOST) throw new Error("The file is too large");
        out += decoder.decode(value, { stream: true });
      }
    });
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return files;
}

const xml = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = (s: string): string => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITY[e.toLowerCase()]!));
const column = (i: number): string => (i >= 26 ? column(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** One Excel file with a sheet for each table. Text stays text, so a cell can never run as a formula. */
export function toXlsx(sheets: { name: string; rows: Cell[][] }[], rtl: boolean): Uint8Array<ArrayBuffer> {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const names = sheets.map((s, i) => xml(s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 28) || `Sheet${i + 1}`));
  const cell = (c: Cell, row: number, i: number) => {
    const at = `${column(i)}${row}`;
    const style = row === 1 ? ' s="1"' : "";
    return c === null || c === "" ? "" : typeof c === "number" && Number.isFinite(c) ? `<c r="${at}"${style}><v>${c}</v></c>` : `<c r="${at}"${style} t="inlineStr"><is><t xml:space="preserve">${xml(String(c))}</t></is></c>`;
  };
  return zip([
    ["[Content_Types].xml", `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${head}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, `${head}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="40" width="18" customWidth="1"/></cols><sheetData>${s.rows.map((r, n) => `<row r="${n + 1}">${r.map((c, j) => cell(c, n + 1, j)).join("")}</row>`).join("")}</sheetData></worksheet>`]),
  ]);
}

const texts = (part: string): string => [...part.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1]!)).join("");
/** Values only, every sheet one after the other. */
export async function fromXlsx(bytes: Uint8Array<ArrayBuffer>): Promise<string[][]> {
  const files = await unzip(bytes);
  const shared = [...((await files.get("xl/sharedStrings.xml")?.()) ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]!));
  const rows: string[][] = [];
  for (const name of [...files.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).toSorted((a, b) => a.localeCompare(b, "en", { numeric: true }))) {
    const sheet = await files.get(name)!();
    for (const row of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells: string[] = [];
      for (const c of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const letters = /\br="([A-Z]+)/.exec(c[1]!)?.[1];
        const i = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : cells.length;
        if (i > 200) continue;
        const kind = /\bt="(\w+)"/.exec(c[1]!)?.[1];
        const value = unxml(/<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1] ?? "");
        while (cells.length < i) cells.push("");
        cells[i] = kind === "s" ? (shared[Number(value)] ?? "") : kind === "inlineStr" ? texts(c[2] ?? "") : value;
      }
      if (cells.some((c) => c.trim())) rows.push(cells);
    }
  }
  return rows;
}

/** Finds the separator by itself, and keeps line breaks and separators inside quotes. */
export function fromCsv(input: string): string[][] {
  const source = input.replace(/^\ufeff/, "");
  const first = source.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const by = [",", ";", "\t", "|"].toSorted((a, b) => first.split(b).length - first.split(a).length)[0]!;
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') (cell += '"', i++);
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === by || c === "\n") {
      rows.at(-1)!.push(cell.replace(/\r$/, ""));
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const charset = (type: string): string => /charset="?([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
function decode(bytes: Uint8Array, name: string): string {
  try {
    return new TextDecoder(name).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
const latin = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const quotedPrintable = (s: string): string => s.replace(/=\r?\n/g, "").replace(/=([\da-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
const word = (s: string): string =>
  s.replace(/\?=\s+=\?/g, "?==?").replace(/=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi, (_, set: string, how: string, body: string) => decode(latin(how.toLowerCase() === "b" ? atob(body) : quotedPrintable(body.replaceAll("_", " "))), set));
export const untag = (h: string): string =>
  unxml(h.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "").replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, "\t").replace(/<[^>]+>/g, "").replaceAll("&nbsp;", " ")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** A saved mail (.eml), read as bytes so that every character set works. */
export function fromMail(bytes: Uint8Array): { from: string; subject: string; date: string; text: string } {
  const raw = Array.from({ length: Math.ceil(bytes.length / 8192) }, (_, i) => String.fromCharCode(...bytes.subarray(i * 8192, (i + 1) * 8192))).join("");
  const part = (source: string, depth = 0): { headers: Map<string, string>; plain: string; rich: string } => {
    const gap = /\r?\n\r?\n/.exec(source);
    const headers = new Map((gap ? source.slice(0, gap.index) : source).replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/).map((l): [string, string] => [l.split(":")[0]!.toLowerCase(), l.slice(l.indexOf(":") + 1).trim()]));
    const body = gap ? source.slice(gap.index + gap[0].length) : "";
    const type = headers.get("content-type") ?? "text/plain";
    const edge = /boundary="?([^";]+)/i.exec(type)?.[1];
    if (/^multipart\//i.test(type) && edge && depth < 6) {
      const inside = body.split(`--${edge}`).slice(1, -1).map((p) => part(p.replace(/^\r?\n/, ""), depth + 1));
      return { headers, plain: inside.map((p) => p.plain).filter(Boolean).join("\n"), rich: inside.map((p) => p.rich).filter(Boolean).join("\n") };
    }
    if (!/^text\//i.test(type) || /attachment/i.test(headers.get("content-disposition") ?? "")) return { headers, plain: "", rich: "" };
    const how = (headers.get("content-transfer-encoding") ?? "").toLowerCase();
    const content = decode(latin(how === "base64" ? atob(body.replace(/[^\w+/=]/g, "")) : how === "quoted-printable" ? quotedPrintable(body) : body), charset(type));
    return /^text\/html/i.test(type) ? { headers, plain: "", rich: content } : { headers, plain: content, rich: "" };
  };
  const mail = part(raw);
  const head = (name: string) => word(mail.headers.get(name) ?? "");
  return { from: head("from"), subject: head("subject"), date: head("date"), text: (mail.plain || untag(mail.rich)).replaceAll("\r\n", "\n").trim() };
}
