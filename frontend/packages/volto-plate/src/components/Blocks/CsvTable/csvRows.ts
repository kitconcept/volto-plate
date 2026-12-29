/**
 * Pure helpers of the CSV table block: parsing a CSV file and turning its
 * rows into the table value the wiki renderer shows.
 */
import Papa from 'papaparse';
import type { TElement } from 'platejs';

import {
  CSV_DELIMITERS,
  csvRowsToTable,
} from '../../../plate/plugins/wiki-csv-paste';

/** The first bytes of the files that are taken for a CSV file by mistake. */
const BINARY_SIGNATURES = [
  [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  [0x50, 0x4b, 0x03, 0x04], // zip: xlsx, docx, ods
  [0x89, 0x50, 0x4e, 0x47], // PNG
  [0x47, 0x49, 0x46, 0x38], // GIF
  [0xff, 0xd8, 0xff], // JPEG
  [0xd0, 0xcf, 0x11, 0xe0], // the old formats of Office, like xls
];

/** How much of a file is searched for NUL bytes. */
const BINARY_CHECK_BYTES = 8192;

const startsWith = (bytes: Uint8Array, start: number[]) =>
  start.every((byte, index) => bytes[index] === byte);

/** The UTF-16 encoding a byte order mark says, or `null`. */
const utf16Encoding = (bytes: Uint8Array) =>
  startsWith(bytes, [0xff, 0xfe])
    ? 'utf-16le'
    : startsWith(bytes, [0xfe, 0xff])
      ? 'utf-16be'
      : null;

/**
 * Whether the bytes are a text file, which is all that tells a CSV file from
 * a PDF, an image or a spreadsheet. A file is binary when it starts like one
 * of the known binary formats or has a NUL byte near its start. Other control
 * characters don't count: old export tools end a file with Ctrl-Z, and a
 * stray one in a cell is no reason to hide the table. UTF-16 with a byte
 * order mark is text, though every other byte of it is NUL.
 *
 * The content type of the file says less: a CSV file is also uploaded as
 * `text/plain`, `application/vnd.ms-excel` or `application/octet-stream`,
 * depending on the computer it comes from.
 */
export function isTextFile(bytes: Uint8Array): boolean {
  if (utf16Encoding(bytes)) return true;
  if (BINARY_SIGNATURES.some((start) => startsWith(bytes, start))) return false;
  return !bytes.subarray(0, BINARY_CHECK_BYTES).includes(0);
}

/**
 * Whether bytes that are not all ASCII look like UTF-8: at least as many
 * valid sequences of several bytes as bytes that fit in none. A
 * Windows-1252 text has its umlauts as single bytes between ASCII, which
 * are never valid UTF-8, and a UTF-8 text with a stray byte, or cut off in
 * the middle of a character, has few of those.
 */
function looksLikeUtf8(bytes: Uint8Array): boolean {
  let valid = 0;
  let invalid = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    if (byte < 0x80) continue;
    const length =
      byte >= 0xc2 && byte <= 0xdf
        ? 2
        : byte >= 0xe0 && byte <= 0xef
          ? 3
          : byte >= 0xf0 && byte <= 0xf4
            ? 4
            : 0;
    let complete = length > 0 && index + length <= bytes.length;
    for (let next = 1; complete && next < length; next += 1) {
      complete = (bytes[index + next] & 0xc0) === 0x80;
    }
    if (complete) {
      valid += 1;
      index += length - 1;
    } else {
      invalid += 1;
    }
  }
  return valid >= invalid;
}

/**
 * The text of a CSV file.
 *
 * - UTF-16 is read by its byte order mark (the "Unicode text" of
 *   spreadsheet programs).
 * - A file that looks like UTF-8 is read as UTF-8; a byte that is no UTF-8
 *   shows as the replacement character, the rest of the text is right.
 * - Any other file is read as Windows-1252, the encoding spreadsheet
 *   programs on Windows write CSV in.
 *
 * A byte order mark and a Ctrl-Z at the end of the file are not part of the
 * text.
 */
export function decodeCsvFile(file: ArrayBuffer | Uint8Array): string {
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(file);
  const utf16 = utf16Encoding(bytes);
  const text = utf16
    ? new TextDecoder(utf16).decode(bytes)
    : decodeBytes(
        startsWith(bytes, [0xef, 0xbb, 0xbf]) ? bytes.subarray(3) : bytes,
      );
  return withoutEndOfFile(text.replace(/^\ufeff/, ''));
}

/** Without the Ctrl-Z (and the line breaks after it) that ends the file. */
function withoutEndOfFile(text: string): string {
  const end = text.trimEnd();
  return end.endsWith('\u001a') ? end.slice(0, -1) : text;
}

const decodeBytes = (bytes: Uint8Array) =>
  new TextDecoder(looksLikeUtf8(bytes) ? 'utf-8' : 'windows-1252').decode(
    bytes,
  );

/**
 * The rows of a CSV file, cells trimmed and every row padded to the width
 * of the widest row, or `null` when the file holds no row. Unlike a paste,
 * the file is known to be CSV, so uneven rows are kept.
 */
export function parseCsvFile(text: string): string[][] | null {
  const result = Papa.parse<string[]>(text.replace(/^\ufeff/, ''), {
    delimitersToGuess: CSV_DELIMITERS,
    skipEmptyLines: 'greedy',
  });
  const rows = result.data.filter((row) => row.some((cell) => cell.trim()));
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((row) => row.length));
  return rows.map((row) => {
    const cells = row.map((cell) => cell.trim());
    while (cells.length < width) cells.push('');
    return cells;
  });
}

/**
 * The table element for the rows, as the wiki renderer expects it: the
 * first row is the header row and every node has an id (the static table
 * looks cells up by id for their size, borders and sort button).
 */
export function csvTableValue(rows: string[][]): TElement[] {
  const table = csvRowsToTable({ getType: (key: string) => key }, rows);
  table.id = 'csv-table';
  (table.children as TElement[]).forEach((row, rowIndex) => {
    row.id = `csv-r${rowIndex}`;
    (row.children as TElement[]).forEach((cell, colIndex) => {
      cell.id = `csv-r${rowIndex}-c${colIndex}`;
      (cell.children[0] as TElement).id = `csv-r${rowIndex}-c${colIndex}-p`;
    });
  });
  return [table];
}
