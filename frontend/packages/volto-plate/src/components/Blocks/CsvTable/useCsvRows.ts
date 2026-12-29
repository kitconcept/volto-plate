/**
 * Loads the CSV file of a CSV table block.
 *
 * The file is fetched through the frontend's own download route
 * (`…/@@download/file`), which forwards the visitor's login to the
 * backend, so a file the visitor may see can be shown. Only files of the
 * site are loaded. The file is read again every time the block is rendered
 * (no cache), so the table always shows the current file.
 */
import { useEffect, useState } from 'react';
import {
  addSubpathPrefix,
  flattenToAppURL,
  isInternalURL,
} from '@plone/volto/helpers/Url/Url';

import { decodeCsvFile, isTextFile, parseCsvFile } from './csvRows';

export type CsvState =
  /** No file chosen yet. */
  | { status: 'empty' }
  /** The address points outside the site. */
  | { status: 'external' }
  | { status: 'loading' }
  /**
   * The file could not be loaded (HTTP status), is not a text file, or holds
   * no rows.
   */
  | { status: 'error'; reason: 'request' | 'notCsv' | 'empty'; detail?: string }
  | { status: 'ready'; rows: string[][]; key: number };

/** A download view of a file field, bare at the end or with the field. */
const DOWNLOAD_VIEW = /\/@@(download|display-file)(\/|$)/;

// Stands for the site, whose own address doesn't matter: only a path keeps it.
const ANY_SITE = 'http://site.invalid';

/**
 * Whether a browser on the site resolves the address to the site. Volto takes
 * every address that starts with a slash as internal, also `//host/path`,
 * which is on another host. Browsers read `/\host/path` the same way, and the
 * URL parser here does too.
 */
function staysOnSite(path: string): boolean {
  try {
    return new URL(path, ANY_SITE).origin === ANY_SITE;
  } catch {
    return false;
  }
}

/**
 * The download address of a file of the site, or `null`.
 *
 * `url` is the address of the File, or already one of its download
 * addresses (`…/@@download/file`, possibly followed by the file name), as
 * a pasted download link or the address plone.restapi resolves the stored
 * `resolveuid` link to for a visitor who cannot edit the File. A download
 * address is used as it is, a bare `…/@@download` gets the field `file`
 * (the frontend forwards only `@@download/*` to the backend); any other
 * address gets `/@@download/file`. Query and fragment are dropped. A site
 * under a subpath gets its prefix, which flattening takes off.
 */
export function csvDownloadUrl(url: string): string | null {
  if (!isInternalURL(url)) return null;
  const path = flattenToAppURL(url)
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  if (!staysOnSite(path)) return null;
  const view = path.match(DOWNLOAD_VIEW);
  if (!view) {
    return addSubpathPrefix(`${path}/@@download/file`);
  } else if (view[2]) {
    return addSubpathPrefix(path);
  } else {
    return addSubpathPrefix(`${path}/file`);
  }
}

/** What the block shows for the response of the download. */
export async function csvResponseState(
  response: Response,
  key: number,
): Promise<CsvState> {
  if (!response.ok) {
    return { status: 'error', reason: 'request', detail: `${response.status}` };
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isTextFile(bytes)) return { status: 'error', reason: 'notCsv' };
  const rows = parseCsvFile(decodeCsvFile(bytes));
  return rows
    ? { status: 'ready', rows, key }
    : { status: 'error', reason: 'empty' };
}

export function useCsvRows(url: string | undefined): CsvState {
  // A block without a file is empty from its first rendering, also on the
  // server, where no effect runs.
  const [state, setState] = useState<CsvState>(() =>
    url ? { status: 'loading' } : { status: 'empty' },
  );

  useEffect(() => {
    if (!url) {
      setState({ status: 'empty' });
      return;
    }
    const downloadUrl = csvDownloadUrl(url);
    if (!downloadUrl) {
      setState({ status: 'external' });
      return;
    }
    const controller = new AbortController();
    const key = Date.now();
    setState({ status: 'loading' });
    fetch(downloadUrl, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then((response) => csvResponseState(response, key))
      .then((next) => {
        // The answer for an address the block has left.
        if (!controller.signal.aborted) setState(next);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          reason: 'request',
          detail: error instanceof Error ? error.message : undefined,
        });
      });
    return () => controller.abort();
  }, [url]);

  return state;
}
