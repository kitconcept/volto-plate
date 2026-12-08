import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  PathApi,
  type Path,
  type TElement,
  type TSelection,
  type Value,
} from 'platejs';
import {
  type PlateEditor,
  type PlateElementProps,
  usePluginOption,
} from 'platejs/react';
import {
  BlockSelectionPlugin,
  createPlatePlugin,
  useEditorSelector,
} from '@plone/plate/components/editor';
import Icon from '@plone/volto/components/theme/Icon/Icon';
import trashSVG from '@plone/volto/icons/delete.svg';
import { defineMessages, useIntl } from 'react-intl';
import { TITLE_BLOCK_TYPE } from './volto-title';

const messages = defineMessages({
  deleteBlock: {
    id: 'Delete block',
    defaultMessage: 'Delete block',
  },
});


const isSelectionInBlock = (
  children: Value,
  selection: TSelection,
  element: TElement,
) => {
  if (!selection) return false;

  const index = selection.anchor.path[0];
  return selection.focus.path[0] === index && children[index] === element;
};

/** Removes the top-level block and puts the caret on the block that follows
 * it, or on the one before when it was the last block, like Volto does. */
const deleteBlock = (editor: PlateEditor, path: Path) => {
  editor.tf.removeNodes({ at: path });

  const target = editor.api.node(path)
    ? path
    : PathApi.hasPrevious(path)
      ? PathApi.previous(path)
      : null;

  if (target) {
    editor.tf.select(target, { edge: 'start', focus: true });
  }
};

function BlockDeleteButton({ editor, element }: PlateElementProps) {
  const intl = useIntl();
  const hasCaret = useEditorSelector(
    (editor) => isSelectionInBlock(editor.children, editor.selection, element),
    [element],
  );
  // Volto blocks such as the image are selected as a whole block.
  const isBlockSelected = usePluginOption(
    BlockSelectionPlugin,
    'isSelected',
    element.id as string | undefined,
  );
  const selected = hasCaret || isBlockSelected;

  const [root, setRoot] = React.useState<HTMLElement | null>(null);


  React.useEffect(() => {
    setRoot(selected ? editor.api.toDOMNode(element) ?? null : null);
  }, [editor, element, selected]);

  if (!selected || !root) return null;

  return createPortal(
    <button
      type="button"
      contentEditable={false}
      className="block-delete-button"
      aria-label={intl.formatMessage(messages.deleteBlock)}
      title={intl.formatMessage(messages.deleteBlock)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        const currentPath = editor.api.findPath(element);
        if (currentPath) deleteBlock(editor, currentPath);
      }}
    >
      <Icon name={trashSVG} size="18px" />
    </button>,
    root,
  );
}

export const VoltoBlockDeletePlugin = createPlatePlugin({
  key: 'voltoBlockDelete',
  editOnly: true,
  render: {
    belowRootNodes: (props) => {
      if (props.path.length !== 1) return null;
      if (props.element.type === TITLE_BLOCK_TYPE) return null;

      return <BlockDeleteButton {...(props as PlateElementProps)} />;
    },
  },
});
