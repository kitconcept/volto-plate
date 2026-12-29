import { TablePlugin } from '@platejs/table/react';
import type { PlateEditor } from 'platejs/react';

const WIKI_TABLE_DEFAULTS = { rowCount: 3, colCount: 3, header: true };

/**
 * Inserts a table the way Confluence does it: 3 × 3 with a header row, while
 * Plate's own default is 2 × 2 without one. Used by the slash menu and the
 * floating toolbar.
 */
export function insertWikiTable(editor: PlateEditor) {
  editor
    .getTransforms(TablePlugin)
    .insert.table(WIKI_TABLE_DEFAULTS, { select: true });
}
