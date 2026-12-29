/**
 * The CSV table block: a CSV file of the site shown as a read-only
 * wiki table, with the sorting and filtering of the page view. Edit and
 * view render the same thing, except while no file is chosen: the editor
 * shows a hint then (the file is picked in the sidebar), the view nothing.
 *
 * The rows are rendered with the wiki page's own read-only renderer, so the
 * table looks and behaves like a table stored in the page.
 */
import React from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { PlateController, PlateRenderer } from '@plone/plate/components/editor';
import wikiEditorRenderer from '../../../plate/presets/wiki-renderer';
import { PlatePluginsProvider } from '../../../plate/context/PlatePluginsProvider';
import { useContentLanguage } from '../../../plate/i18n/contentLanguage';
import { contentTranslation } from '../../../plate/i18n/contentTranslation';

import { csvTableValue } from './csvRows';
import { useCsvRows } from './useCsvRows';

const messages = defineMessages({
  chooseFile: {
    id: 'Choose a CSV file in the sidebar.',
    defaultMessage: 'Choose a CSV file in the sidebar.',
  },
  loading: {
    id: 'Loading the CSV file…',
    defaultMessage: 'Loading the CSV file…',
  },
  external: {
    id: 'Only CSV files of this site can be shown.',
    defaultMessage: 'Only CSV files of this site can be shown.',
  },
  empty: {
    id: 'The CSV file holds no rows.',
    defaultMessage: 'The CSV file holds no rows.',
  },
  notCsv: {
    id: 'The file is not a CSV file.',
    defaultMessage: 'The file is not a CSV file.',
  },
  request: {
    id: 'The CSV file could not be loaded.',
    defaultMessage: 'The CSV file could not be loaded.',
  },
});

export type CsvTableData = { url?: string };

const NO_DISCUSSIONS: never[] = [];
const NO_USERS = {};

function Message({ children }: { children: React.ReactNode }) {
  return <p className="csv-table-message">{children}</p>;
}

export function CsvTable({
  data,
  editing = false,
}: {
  data: CsvTableData;
  /** In the editor: shows the hint to choose a file while there is none. */
  editing?: boolean;
}) {
  const intl = useIntl();
  const translation = React.useMemo(() => contentTranslation(intl), [intl]);
  // The numbers of the file sort as the page that holds the block writes
  // them.
  const contentLanguage = useContentLanguage();
  const state = useCsvRows(data.url);
  const value = React.useMemo(
    () => (state.status === 'ready' ? csvTableValue(state.rows) : null),
    [state],
  );

  if (state.status === 'empty') {
    return editing ? (
      <Message>{intl.formatMessage(messages.chooseFile)}</Message>
    ) : null;
  }
  if (state.status === 'external') {
    return <Message>{intl.formatMessage(messages.external)}</Message>;
  }
  if (state.status === 'error') {
    return (
      <Message>
        {intl.formatMessage(messages[state.reason])}
        {state.detail ? ` (${state.detail})` : ''}
      </Message>
    );
  }
  if (state.status !== 'ready' || !value) {
    return <Message>{intl.formatMessage(messages.loading)}</Message>;
  }

  // The renderer takes its value once; a new key renders a newly read file.
  return (
    <div className="csv-table" data-csv-url={data.url}>
      <PlateController>
        <PlatePluginsProvider
          initialDiscussions={NO_DISCUSSIONS}
          initialUsers={NO_USERS}
          readOnly
        >
          <PlateRenderer
            key={state.key}
            editorConfig={wikiEditorRenderer}
            value={value}
            t={translation.t}
            language={translation.language}
            contentLanguage={contentLanguage}
          />
        </PlatePluginsProvider>
      </PlateController>
    </div>
  );
}
