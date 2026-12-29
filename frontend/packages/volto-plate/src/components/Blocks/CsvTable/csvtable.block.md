---
block: csvtable
---

Shows a CSV file of the site as a table, in a page that stores a Plate document. Readers can sort and filter it. The file is read again with every visit, so the table always shows the current file.

It's not offered in the block chooser of other pages: it's a `ploneBlock` node of a Plate document.

The first row of the file is the header row. The values are separated by semicolons, tabs, or commas. The file is read as UTF-8, as Windows-1252 when it doesn't look like UTF-8, or as UTF-16 when it starts with a byte order mark (the "Unicode text" export of spreadsheet programs). A binary file, such as a PDF, an image, or a spreadsheet, shows a message instead of a table.

The table is rendered in the browser, after the page is shown: the server sends only a loading message, and the browser downloads the file and renders all of it as one table. The time grows with the number of rows, so a file with thousands of rows makes the table slow to appear.

### Fields

- `url`: the path of a File content item of the site, for example `/my-folder/budget.csv`. Files of other sites aren't shown.

### Example

```json
{
  "type": "ploneBlock",
  "@type": "csvtable",
  "url": "/projects/budget.csv",
  "children": [{ "text": "" }]
}
```
