import {
  BoldIcon,
  Code2Icon,
  ItalicIcon,
  StrikethroughIcon,
  TableIcon,
  // UnderlineIcon,
  // WandSparklesIcon,
} from 'lucide-react';
import { KEYS } from 'platejs';
import { useEditorReadOnly, useEditorRef } from 'platejs/react';
import { defineMessages, useIntl } from 'react-intl';

// import { AIToolbarButton } from '@plone/plate/components/ui/ai-toolbar-button';
import { CommentToolbarButton } from '@plone/plate/components/ui/comment-toolbar-button';
import { LinkToolbarButton } from '@plone/plate/components/ui/link-toolbar-button';
import { MarkToolbarButton } from '@plone/plate/components/ui/mark-toolbar-button';
import { MoreToolbarButton } from '@plone/plate/components/ui/more-toolbar-button';
import { BlockWidthToolbarButton } from '@plone/plate/components/ui/block-width-toolbar-button';
import { SuggestionToolbarButton } from '@plone/plate/components/ui/suggestion-toolbar-button';
import {
  ToolbarButton,
  ToolbarGroup,
} from '@plone/plate/components/ui/toolbar';
import { TurnIntoToolbarButton } from '@plone/plate/components/ui/turn-into-toolbar-button';
import {
  BulletedListToolbarButton,
  NumberedListToolbarButton,
  TodoListToolbarButton,
} from '@plone/plate/components/ui/list-toolbar-button';
import { ClearFormattingToolbarButton } from './clear-formatting-toolbar-button';
import { insertWikiTable } from './insert-wiki-table';

const messages = defineMessages({
  insertTable: {
    id: 'Insert table',
    defaultMessage: 'Insert table',
  },
});

function InsertTableToolbarButton() {
  const editor = useEditorRef();
  const intl = useIntl();

  return (
    <ToolbarButton
      tooltip={intl.formatMessage(messages.insertTable)}
      onClick={() => {
        insertWikiTable(editor);
        editor.tf.focus();
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <TableIcon />
    </ToolbarButton>
  );
}

export function FloatingToolbarButtons() {
  const readOnly = useEditorReadOnly();

  return (
    <>
      {!readOnly && (
        <>
          {/* <ToolbarGroup>
            <AIToolbarButton tooltip="AI commands">
              <WandSparklesIcon />
              Ask AI
            </AIToolbarButton>
          </ToolbarGroup> */}

          <ToolbarGroup>
            <MarkToolbarButton nodeType={KEYS.bold} tooltip="Bold (⌘+B)">
              <BoldIcon />
            </MarkToolbarButton>

            <MarkToolbarButton nodeType={KEYS.italic} tooltip="Italic (⌘+I)">
              <ItalicIcon />
            </MarkToolbarButton>

            {/* <MarkToolbarButton
              nodeType={KEYS.underline}
              tooltip="Underline (⌘+U)"
            >
              <UnderlineIcon />
            </MarkToolbarButton> */}

            <MarkToolbarButton
              nodeType={KEYS.strikethrough}
              tooltip="Strikethrough (⌘+⇧+M)"
            >
              <StrikethroughIcon />
            </MarkToolbarButton>

            <LinkToolbarButton />

            <MarkToolbarButton nodeType={KEYS.code} tooltip="Code (⌘+E)">
              <Code2Icon />
            </MarkToolbarButton>

            <ClearFormattingToolbarButton />

            <TurnIntoToolbarButton />
          </ToolbarGroup>

          <ToolbarGroup>
            <NumberedListToolbarButton />
            <BulletedListToolbarButton />
            <TodoListToolbarButton />
            <BlockWidthToolbarButton />
            <InsertTableToolbarButton />
          </ToolbarGroup>
        </>
      )}

      <ToolbarGroup>
        <CommentToolbarButton />
        <SuggestionToolbarButton />

        {!readOnly && <MoreToolbarButton />}
      </ToolbarGroup>
    </>
  );
}
