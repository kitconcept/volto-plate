import { getEditorHandle, setSelection } from '@platejs/playwright';

import { createContent, createWikiPage } from './content';
import { login } from './login';
import { waitForPlateEditorReady } from './plate';
import { expect, test } from './test';

const DROP_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WnSUs8AAAAASUVORK5CYII=';

function withEmptySomersaultBody(body: Record<string, unknown>) {
  const title = typeof body.title === 'string' ? body.title : '';

  return {
    ...body,
    blocks: {
      main: {
        '@type': 'plate',
        value: [
          { type: 'title', children: [{ text: title }] },
          { type: 'p', children: [{ text: '' }] },
        ],
      },
    },
  };
}

async function dropImageFile(
  page: Parameters<typeof test>[0]['page'],
  editableSelector = '.slate-editor[data-slate-editor]',
) {
  await page.locator(editableSelector).evaluate(
    (element, { base64, mimeType, name }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const file = new File([bytes], name, { type: mimeType });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);

      const rect = (element as HTMLElement).getBoundingClientRect();
      const event = new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 10,
        clientY: rect.top + 10,
      });

      Object.defineProperty(event, 'dataTransfer', {
        configurable: true,
        value: dataTransfer,
      });

      element.dispatchEvent(event);
    },
    {
      base64: DROP_IMAGE_BASE64,
      mimeType: 'image/png',
      name: 'drop-image.png',
    },
  );
}

async function dropIntoFirstParagraph(
  page: Parameters<typeof test>[0]['page'],
) {
  const editor = page.locator('.slate-editor[data-slate-editor]');
  const editorHandle = await getEditorHandle(page, editor);

  await setSelection(page, editorHandle, {
    anchor: { path: [1, 0], offset: 0 },
    focus: { path: [1, 0], offset: 0 },
  });

  const uploadResponsePromise = page.waitForResponse((response) => {
    return (
      response.request().method() === 'POST' &&
      response.url().includes('/++api++/') &&
      response.request().postData()?.includes('"@type":"Image"') === true
    );
  });

  await dropImageFile(page);

  const uploadResponse = await uploadResponsePromise;
  const uploadPayload = (await uploadResponse.json()) as {
    '@id'?: string;
    title?: string;
  };
  const uploadedPath = uploadPayload['@id']
    ? new URL(uploadPayload['@id'], 'http://localhost').pathname
    : undefined;

  await expect
    .poll(async () => {
      return editorHandle.evaluate((currentEditor: any) => {
        const imageNode = currentEditor.children.find(
          (node: Record<string, unknown>) => node?.['@type'] === 'plateimage',
        );

        return imageNode
          ? {
              alt: imageNode.alt,
              blockType: imageNode['@type'],
              type: imageNode.type,
              url: imageNode.url,
            }
          : null;
      });
    })
    .toEqual({
      alt: uploadPayload.title ?? 'drop-image.png',
      blockType: 'plateimage',
      type: 'ploneBlock',
      url: uploadedPath,
    });

  // The image renders in the editor straight away, before the server
  // enhances the block data on save.
  const image = page.locator(
    `.slate-editor[data-slate-editor] img[alt="${uploadPayload.title ?? 'drop-image.png'}"]`,
  );
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  return uploadResponse;
}

test('Dropping an image uploads to the content base URL in edit view', async ({
  page,
}) => {
  await login(page);

  const wikiId = 'wiki-image-drop-edit';
  const pageId = 'image-drop-edit-page';
  const { contentPath } = await createWikiPage(page, {
    contentId: pageId,
    contentTitle: 'Image drop edit page',
    wikiId,
    transition: 'publish',
    bodyModifier: withEmptySomersaultBody,
  });

  await page.goto(`${contentPath}/edit`, { waitUntil: 'networkidle' });
  await waitForPlateEditorReady(page);

  const uploadResponse = await dropIntoFirstParagraph(page);

  expect(uploadResponse.url()).toContain(`/++api++${contentPath}`);
  expect(uploadResponse.url()).not.toContain(`/${pageId}/edit`);
});

test('Dropping an image uploads to the parent folder in add view', async ({
  page,
}) => {
  await login(page);

  const workspaceId = 'image-drop-add-workspace';
  await createContent(page, {
    contentType: 'Workspace',
    contentId: workspaceId,
    contentTitle: 'Image drop add workspace',
    transition: 'publish',
  });

  await page.goto(`/${workspaceId}/add?type=WikiPage`, {
    waitUntil: 'networkidle',
  });
  await waitForPlateEditorReady(page);

  const uploadResponse = await dropIntoFirstParagraph(page);

  expect(uploadResponse.url()).toContain(`/++api++/${workspaceId}`);
  expect(uploadResponse.url()).not.toContain('/add?type=WikiPage');
});

test('Dropping a file that is no image leaves the page as it is', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);

  const { contentPath } = await createWikiPage(page, {
    contentId: 'file-drop-page',
    contentTitle: 'File drop page',
    wikiId: 'wiki-file-drop',
    transition: 'publish',
    bodyModifier: withEmptySomersaultBody,
  });
  await page.goto(`${contentPath}/edit`, { waitUntil: 'networkidle' });
  await waitForPlateEditorReady(page);
  const editable = page.locator('.slate-editor[data-slate-editor]');
  const editorHandle = await getEditorHandle(page, editable);
  const texts = () =>
    editorHandle.evaluate((editor: any) =>
      editor.children.map((node: any) => [node.type, node.children[0].text]),
    );
  const before = await texts();

  // The file is dragged over the paragraph and dropped on it, as the drag
  // and drop of blocks sees it.
  await editable
    .locator('[data-slate-node="element"]')
    .nth(1)
    .evaluate((element) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(
        new File(['%PDF-1.7'], 'notes.pdf', { type: 'application/pdf' }),
      );
      const rect = element.getBoundingClientRect();
      for (const type of ['dragenter', 'dragover', 'dragover', 'drop']) {
        element.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + 20,
            clientY: rect.top + rect.height / 2,
            dataTransfer,
          }),
        );
      }
    });

  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  expect(await texts()).toEqual(before);
  expect(before).toEqual([
    ['title', 'File drop page'],
    ['p', ''],
  ]);
});
