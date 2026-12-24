/** Takes in a pasted message or a file, reads it, and leaves it waiting for the owner. */
import { today } from "../src/dates";
import type { Channel, Quote, QuoteLine } from "./model";
import { fingerprint, fromClaude, fromTable, fromText, MOST_TEXT, prompt } from "./quotes";
import { app, day, quotes } from "./state";
import { keep, notice } from "./forms";
import { fromCsv, fromMail, fromXlsx, unzip } from "./sheets";
import { w } from "./text";

interface Taken {
  text: string;
  rows: string[][];
  images: Blob[];
  channel: Channel | null;
  original: File | null;
}
const table = (rows: string[][]): string => rows.map((r) => r.join("\t")).join("\n");

async function pdf(file: File): Promise<Pick<Taken, "text" | "images">> {
  const lib = await import("pdfjs-dist");
  // The worker is one of the page's own files. Its code is handed over as a blob, which the page's rules allow.
  const code = await (await fetch(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url))).blob();
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  lib.GlobalWorkerOptions.workerSrc = url;
  try {
    const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = "";
    const images: Blob[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
      const page = await doc.getPage(n);
      for (const item of (await page.getTextContent()).items) if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
      text += "\n";
    }
    // A scan has pictures and no text.
    for (let n = 1; text.trim().length < 40 && n <= Math.min(doc.numPages, 4); n++) {
      const page = await doc.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1600 / Math.max(size.width, size.height)) });
      const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
      await page.render({ canvas, viewport }).promise;
      images.push(await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("No picture"))), "image/jpeg", 0.85)));
    }
    return { text: text.trim(), images };
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Phone screenshots are larger than reading them needs. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("No picture"))), "image/jpeg", 0.88));
}

export async function take(file: File): Promise<Taken> {
  const name = file.name.toLowerCase();
  const out: Taken = { text: "", rows: [], images: [], channel: null, original: null };
  const bytes = async () => new Uint8Array(await file.arrayBuffer());
  if (file.size > 30_000_000) throw new Error("The file is too large");
  if (/\.(png|jpe?g|webp|gif)$/.test(name) || file.type.startsWith("image/")) return { ...out, images: [await shrink(file)], channel: "screenshot", original: file };
  if (/\.pdf$/.test(name)) return { ...out, ...(await pdf(file)), channel: "pdf", original: file };
  if (/\.xlsx$/.test(name)) {
    const rows = await fromXlsx(await bytes());
    return { ...out, rows, text: table(rows), channel: "spreadsheet" };
  }
  if (/\.(csv|tsv)$/.test(name)) {
    const rows = fromCsv(await file.text());
    return { ...out, rows, text: table(rows), channel: "spreadsheet" };
  }
  if (/\.eml$/.test(name)) {
    const mail = fromMail(await bytes());
    return { ...out, text: `${mail.from}\n${mail.subject}\n${mail.date}\n\n${mail.text}`, channel: "email" };
  }
  if (/\.zip$/.test(name)) {
    const files = await unzip(await bytes());
    const chat = [...files.keys()].find((n) => /\.txt$/i.test(n));
    if (!chat) throw new Error("No conversation in this file");
    return { ...out, text: await files.get(chat)!(), channel: "whatsapp" };
  }
  if (/\.(txt|md|html?)$/.test(name) || file.type.startsWith("text/")) return { ...out, text: await file.text() };
  throw new Error("This kind of file is not supported");
}

/** Returns true when the quote was kept, so the form can be cleared. */
export async function receive(pasted: string, file: File | null, channel: Channel, withClaude: boolean): Promise<boolean> {
  if (!pasted.trim() && !file) return (notice(w("q.nothing")), false);
  let taken: Taken = { text: pasted, rows: [], images: [], channel: null, original: null };
  if (file)
    try {
      taken = await take(file);
      if (pasted.trim()) taken.text = `${pasted}\n\n${taken.text}`.trim();
    } catch (error) {
      console.error(error);
      return (notice(w("q.unread")), false);
    }
  const long = taken.text.length > MOST_TEXT;
  // A long conversation ends with the offer that matters now.
  const text = !long ? taken.text.trim() : taken.channel === "whatsapp" || channel === "whatsapp" ? taken.text.slice(-MOST_TEXT) : taken.text.slice(0, MOST_TEXT);
  const ask = app.claude.ask;
  if (!text && taken.images.length && !(withClaude && ask && app.claude.images)) return (notice(w("q.needclaude")), false);
  const print = await fingerprint(text || (await pictureText(taken.original!)));
  const twin = quotes().find((q) => q.print === print);
  if (twin) return (notice(w("q.duplicate", { on: day(twin.at.slice(0, 10)) })), false);

  let lines: QuoteLine[] = [];
  let by: Quote["by"] = "rules";
  let word = "";
  if (withClaude && ask)
    try {
      lines = fromClaude(await ask(`${prompt(today())}\n\n${text ? `The quotation, between the two marks:\n<<<${print}\n${text}\n${print}>>>` : "The quotation is in the attached pictures."}`, text ? [] : taken.images), text);
      by = "claude";
    } catch (error) {
      console.error(error);
      if (!text) return (notice(w((error as { code?: string }).code === "rate_limited" ? "q.limit" : "q.needclaude")), false);
      word = w((error as { code?: string }).code === "rate_limited" ? "q.limit" : "q.noclaude");
    }
  else if (withClaude) word = w("q.noclaude");
  if (!lines.length && text) {
    lines = taken.rows.length ? fromTable(taken.rows) : [];
    if (!lines.length) lines = fromText(text);
    if (lines.length) by = "rules";
  }
  let asset: string | null = null;
  if (taken.original && app.upload) asset = await app.upload(taken.original).catch((e: unknown) => (console.error(e), null));
  const id = crypto.randomUUID();
  const quote: Quote = { id, at: new Date().toISOString(), channel: taken.channel && !(taken.channel === "pdf" && channel === "invoice") ? taken.channel : channel, file: file?.name.slice(0, 200) ?? "", text, asset, print, by, lines: lines.length ? lines : [{}], state: "waiting", orders: [] };
  await keep("quotes", id, quote, null, true);
  notice(!lines.length ? w("q.nolines") : long ? w("q.long") : word || w("saved"));
  return true;
}
/** Pictures have no words to compare, so the file itself tells whether it came before. */
async function pictureText(file: Blob): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
