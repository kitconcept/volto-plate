import { describe, expect, it } from 'vitest';
import type { TElement } from 'platejs';
import {
  csvTableValue,
  decodeCsvFile,
  isTextFile,
  parseCsvFile,
} from './csvRows';

const latin1 = (text: string) => Uint8Array.from(Buffer.from(text, 'latin1'));
const utf8 = (text: string) => new TextEncoder().encode(text);
const utf16 = (text: string, bigEndian = false) => {
  const bytes = Buffer.from(`\ufeff${text}`, 'utf16le');
  return Uint8Array.from(bigEndian ? bytes.swap16() : bytes);
};

describe('isTextFile', () => {
  it('is true for CSV in UTF-8 and in Windows encoding', () => {
    expect(isTextFile(utf8('a;b\r\nJürgen;€\n'))).toBe(true);
    expect(isTextFile(latin1('a;b\r\nJ\xfcrgen;\x80\n'))).toBe(true);
    expect(isTextFile(latin1('\xef\xbb\xbfa\tb\n1\t2\f'))).toBe(true);
    expect(isTextFile(new Uint8Array())).toBe(true);
  });

  it('is true for a file that ends with Ctrl-Z or has a control character in a cell', () => {
    expect(isTextFile(latin1('a;b\r\n1;2\r\n\x1a'))).toBe(true);
    expect(isTextFile(latin1('a;b\r\n1\x1b;2\r\n'))).toBe(true);
    expect(isTextFile(latin1('a;b\r\n1\x07;2\x01\r\n'))).toBe(true);
  });

  it('is true for UTF-16 with a byte order mark', () => {
    expect(isTextFile(utf16('a\tb\r\n1\t2\r\n'))).toBe(true);
    expect(isTextFile(utf16('a\tb\r\n1\t2\r\n', true))).toBe(true);
  });

  it('is false for the binary formats, by their first bytes', () => {
    for (const start of [
      '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n',
      // A PDF without a binary byte.
      '%PDF-1.4\n1 0 obj\n<< >>\nendobj\n',
      'PK\x03\x04\x14[Content_Types].xml',
      '\x89PNG\r\n\x1a\n',
      'GIF89a',
      '\xff\xd8\xff\xe0JFIF',
      '\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1',
    ]) {
      expect(isTextFile(latin1(start))).toBe(false);
    }
  });

  it('is false for a file with a NUL byte near its start', () => {
    expect(isTextFile(latin1('a;b\n1\x00;2\n'))).toBe(false);
    // UTF-16 without a byte order mark.
    expect(isTextFile(latin1('a\x00;\x00b\x00'))).toBe(false);
    const late = new Uint8Array(9000).fill(0x61);
    late[8191] = 0;
    expect(isTextFile(late)).toBe(false);
    late[8191] = 0x61;
    late[8192] = 0;
    expect(isTextFile(late)).toBe(true);
  });
});

describe('decodeCsvFile', () => {
  const TEXT = 'Name;Ort\nJürgen Weiß;Köln\nZoë;Ærø €\n';
  // What a spreadsheet program on Windows writes for the text.
  const windows1252 = (text: string) =>
    Uint8Array.from(text, (char) => (char === '€' ? 0x80 : char.charCodeAt(0)));
  const BOM = [0xef, 0xbb, 0xbf];

  it('reads UTF-8', () => {
    expect(decodeCsvFile(utf8(TEXT))).toBe(TEXT);
  });

  it('reads UTF-8 with a byte order mark, without the mark', () => {
    expect(decodeCsvFile(new Uint8Array([...BOM, ...utf8(TEXT)]))).toBe(TEXT);
  });

  it('reads a file that is not UTF-8 as Windows-1252', () => {
    const bytes = windows1252(TEXT);
    expect(new TextDecoder().decode(bytes)).toContain('J\ufffdrgen');
    expect(decodeCsvFile(bytes)).toBe(TEXT);
  });

  it('takes an array buffer, as a response gives it', () => {
    expect(decodeCsvFile(windows1252('Jürgen').buffer)).toBe('Jürgen');
  });

  it('reads plain ASCII the same in both encodings', () => {
    expect(decodeCsvFile(utf8('a;b\n1;2'))).toBe('a;b\n1;2');
  });

  it('keeps the umlauts of a UTF-8 file with one stray byte', () => {
    // "Köln" once more, with the ö as the single byte of Windows-1252.
    const bytes = new Uint8Array([...utf8(TEXT), ...latin1('K\xf6ln\n')]);
    expect(decodeCsvFile(bytes)).toBe(`${TEXT}K\ufffdln\n`);
  });

  it('keeps the umlauts of a UTF-8 file that is cut off in a character', () => {
    const bytes = utf8(`${TEXT}Zo\u00eb`).slice(0, -1);
    expect(decodeCsvFile(bytes)).toBe(`${TEXT}Zo\ufffd`);
  });

  it('never leaves a byte order mark in the first cell', () => {
    const stray = latin1('K\xf6ln\n');
    // UTF-8 with a mark and a stray byte.
    expect(
      decodeCsvFile(new Uint8Array([...BOM, ...utf8(TEXT), ...stray])),
    ).toBe(`${TEXT}K\ufffdln\n`);
    // Windows-1252 that starts with the bytes of the mark.
    expect(decodeCsvFile(new Uint8Array([...BOM, ...windows1252(TEXT)]))).toBe(
      TEXT,
    );
    expect(parseCsvFile(decodeCsvFile(utf16('Name\tOrt\n')))).toEqual([
      ['Name', 'Ort'],
    ]);
  });

  it('reads one umlaut and one stray byte as UTF-8', () => {
    const bytes = new Uint8Array([...utf8('Jürgen;'), ...latin1('K\xf6ln\n')]);
    expect(decodeCsvFile(bytes)).toBe('Jürgen;K\ufffdln\n');
  });

  it('reads a single umlaut of a Windows-1252 file', () => {
    expect(decodeCsvFile(latin1('Name;Ort\nJ\xfcrgen;Bonn\n'))).toBe(
      'Name;Ort\nJürgen;Bonn\n',
    );
  });

  it('reads UTF-16 by its byte order mark, tab separated', () => {
    const text = 'Name\tOrt\r\nJürgen Weiß\tKöln\r\n';
    const rows = [
      ['Name', 'Ort'],
      ['Jürgen Weiß', 'Köln'],
    ];
    expect(decodeCsvFile(utf16(text))).toBe(text);
    expect(decodeCsvFile(utf16(text, true))).toBe(text);
    expect(parseCsvFile(decodeCsvFile(utf16(text)))).toEqual(rows);
    expect(parseCsvFile(decodeCsvFile(utf16(text, true)))).toEqual(rows);
  });

  it('leaves out a Ctrl-Z at the end of the file', () => {
    expect(decodeCsvFile(latin1('a;b\r\n1;2\r\n\x1a'))).toBe('a;b\r\n1;2\r\n');
    expect(parseCsvFile(decodeCsvFile(latin1('a;b\r\n1;2\x1a')))).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    // Not one inside the file.
    expect(decodeCsvFile(latin1('a\x1ab\n'))).toBe('a\x1ab\n');
  });
});

describe('parseCsvFile', () => {
  it('reads a semicolon file with a byte order mark and blank lines', () => {
    expect(parseCsvFile('﻿Name;Ort\r\nMiriam;Bonn\r\n\r\n')).toEqual([
      ['Name', 'Ort'],
      ['Miriam', 'Bonn'],
    ]);
  });

  it('pads short rows to the widest row', () => {
    expect(parseCsvFile('a,b,c\n1,2\n3,4,5,6')).toEqual([
      ['a', 'b', 'c', ''],
      ['1', '2', '', ''],
      ['3', '4', '5', '6'],
    ]);
  });

  it('accepts a single column', () => {
    expect(parseCsvFile('Zeile\neins\nzwei')).toEqual([
      ['Zeile'],
      ['eins'],
      ['zwei'],
    ]);
  });

  it('is null for an empty file', () => {
    expect(parseCsvFile('')).toBeNull();
    expect(parseCsvFile('\n \n')).toBeNull();
  });
});

describe('csvTableValue', () => {
  it('builds a table with a header row and ids on every node', () => {
    const [table] = csvTableValue([
      ['Name', 'Ort'],
      ['Miriam', 'Bonn'],
    ]);
    expect(table.type).toBe('table');
    expect(table.id).toBe('csv-table');
    const rows = table.children as TElement[];
    expect(rows.map((row) => row.id)).toEqual(['csv-r0', 'csv-r1']);
    expect(
      rows.map((row) => (row.children as TElement[]).map((cell) => cell.type)),
    ).toEqual([
      ['th', 'th'],
      ['td', 'td'],
    ]);
    expect(
      rows.map((row) => (row.children as TElement[]).map((cell) => cell.id)),
    ).toEqual([
      ['csv-r0-c0', 'csv-r0-c1'],
      ['csv-r1-c0', 'csv-r1-c1'],
    ]);
    expect((rows[1].children[0] as TElement).children[0]).toEqual({
      type: 'p',
      id: 'csv-r1-c0-p',
      children: [{ text: 'Miriam' }],
    });
  });
});
