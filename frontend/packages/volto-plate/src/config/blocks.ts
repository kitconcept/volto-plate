import type { ConfigType } from '@plone/registry';
import { ImageSchema } from '../components/Blocks/Image/schema';
import type { BlockConfigBase } from '@plone/types';
import ImageEdit from '../components/Blocks/Image/Edit';
import ImageView from '../components/Blocks/Image/View';
import CsvTableEdit from '../components/Blocks/CsvTable/Edit';
import CsvTableView from '../components/Blocks/CsvTable/View';
import { CsvTableSchema } from '../components/Blocks/CsvTable/schema';
import tableSVG from '@plone/volto/icons/table.svg';
// Backport Seven's typings
declare module '@plone/types' {
  export interface BlocksConfigData {
    plateimage: BlockConfigBase;
    csvtable: BlockConfigBase;
  }
  export interface PlateBlocksConfigData {
    [key: string]: PlateBlockConfigBase;
  }
  export interface PlateBlockConfigBase {
    blockWidth?: BlockWidthConfig;
  }
  export interface BlockWidthConfig {
    defaultWidth?: string;
    widths?: readonly string[];
  }
  export interface plateBlocksConfig {
    plateBlocksConfig: PlateBlocksConfigData;
  }
  export interface BlocksConfig {
    plateBlocksConfig: PlateBlocksConfigData;
  }
}

/** Native Plate block types that can be top-level blocks in a wiki page. */
export const NATIVE_BLOCK_TYPES = [
  'title',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'hr',
  'code_block',
  'code_drawing',
  'table',
  'toc',
  'callout',
  'column_group',
  'img',
  'video',
  'audio',
  'file',
  'media_embed',
] as const;

export default function install(config: ConfigType) {
  if (!config.blocks.plateBlocksConfig) {
    config.blocks.plateBlocksConfig = {};
  }

  config.registerUtility({
    type: 'styleFieldDefinition',
    name: 'blockWidth',
    method: () => config.blocks.widths ?? [],
  });

  const align = [
    { name: 'center', label: 'Center', style: { '--block-alignment': 'none' } },
    { name: 'left', label: 'Left', style: { '--block-alignment': 'left' } },
    { name: 'right', label: 'Right', style: { '--block-alignment': 'right' } },
  ];

  config.registerUtility({
    type: 'styleFieldDefinition',
    name: 'align',
    method: () => align,
  });

  const size = [
    {
      name: 'l',
      label: 'Large',
      style: {},
    },
    {
      name: 'm',
      label: 'Medium',
      style: { '--block-size': '300px' },
    },
    {
      name: 's',
      label: 'Small',
      style: { '--block-size': '220px' },
    },
  ];

  config.registerUtility({
    type: 'styleFieldDefinition',
    name: 'size',
    method: () => size,
  });

  // Register a dedicated Plone block config for wiki images so we can reuse
  // Aurora's ploneBlock adapter while keeping the custom Volto edit component.
  config.blocks.blocksConfig.plateimage = {
    ...config.blocks.blocksConfig.image,
    ...config.blocks.blocksConfig.plateimage,
    id: 'plateimage',
    blockSchema: ImageSchema,
    edit: ImageEdit,
    view: ImageView,
    restricted: true,
    schemaEnhancer: undefined,
  };

  // A CSV file of the site shown as a wiki table, only in Plate documents.
  config.blocks.blocksConfig.csvtable = {
    id: 'csvtable',
    title: 'CSV table',
    icon: tableSVG,
    group: 'common',
    view: CsvTableView,
    edit: CsvTableEdit,
    blockSchema: CsvTableSchema,
    restricted: true,
    mostUsed: false,
    sidebarTab: 1,
  };

  // Every top-level native block of the wiki editor is registered, so the
  // editor stores its width as soon as the block is created. An unregistered
  // block only gets its width when the page is loaded again, which the
  // history diff then shows as a change nobody made.
  //
  // The styles need the entries too: `@plone/plate` gives a block its
  // `data-block-type` and a list item its `data-list-style-type` only when
  // its type is registered here, and `theme/typeset.scss` finds list items
  // by that attribute.
  for (const type of NATIVE_BLOCK_TYPES) {
    config.blocks.plateBlocksConfig[type] = {
      ...config.blocks.plateBlocksConfig[type],
      blockWidth: {
        defaultWidth: 'default',
        widths: ['default'],
      },
    };
  }

  // Tables can be wider than the text. `medium` is a step that only tables
  // have: it's not in `config.blocks.widths`, `@plone/plate` styles it.
  config.blocks.plateBlocksConfig.table.blockWidth = {
    defaultWidth: 'default',
    widths: ['default', 'medium', 'layout', 'full'],
  };

  return config;
}
