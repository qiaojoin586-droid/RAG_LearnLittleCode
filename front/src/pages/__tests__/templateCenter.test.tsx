// @vitest-environment jsdom
/**
 * 模板中心页面测试
 *
 * 覆盖：列表渲染与安全预览、loading / error 重试、Tab 点击与键盘切换、
 * 创建（请求参数 / 校验 / 后端错误消息）、编辑、删除二次确认、
 * 使用模板创建笔记并跳转、旧结构降级、嵌入 PPT 模板的列表与删除。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/noteTemplates', () => ({
  noteTemplatesApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    detail: vi.fn(),
  },
}));
vi.mock('../../api/notes', () => ({
  notesApi: {
    create: vi.fn(),
    list: vi.fn(),
    detail: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock('../../api/pptTemplates', () => ({
  pptTemplatesApi: {
    list: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
  },
}));

import TemplateCenter from '../TemplateCenter';
import { noteTemplatesApi } from '../../api/noteTemplates';
import { notesApi } from '../../api/notes';
import { pptTemplatesApi } from '../../api/pptTemplates';
import type { ApiResponse, Note, NoteTemplate } from '../../types/api';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

function apiResponse<T>(data: T): AxiosResponse<ApiResponse<T>> {
  return {
    data: { code: 0, message: 'ok', data, request_id: 'test' },
  } as AxiosResponse<ApiResponse<T>>;
}

function makeTemplate(
  overrides: Partial<NoteTemplate> & Pick<NoteTemplate, 'id' | 'name'>,
): NoteTemplate {
  return {
    user_id: 'user-1',
    content_structure: { content: '# 默认正文' },
    category: null,
    sort_order: 0,
    created_at: '2026-12-01T12:00:00',
    updated_at: '2026-12-18T12:00:00',
    ...overrides,
  };
}

function makeNote(overrides: Partial<Note> & Pick<Note, 'id'>): Note {
  return {
    user_id: 'user-1',
    title: '笔记',
    content: '正文',
    tags: [],
    category: null,
    category_id: null,
    is_pinned: false,
    format: 'md',
    created_at: '2026-12-19T12:00:00',
    updated_at: '2026-12-19T12:00:00',
    ...overrides,
  };
}

function RouteProbe() {
  const location = useLocation();
  return <div data-route-probe="true">{location.pathname}</div>;
}

function renderPage() {
  return (
    <MemoryRouter initialEntries={['/templates']}>
      <Routes>
        <Route path="/templates" element={<TemplateCenter />} />
        <Route path="/notes/:id" element={<RouteProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount() {
  await act(async () => {
    root.render(renderPage());
  });
  await settle();
}

function allButtons(scope: ParentNode = container): HTMLButtonElement[] {
  return [...scope.querySelectorAll('button')] as HTMLButtonElement[];
}

function normalizeText(node: Element): string {
  return (node.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function findButton(label: string, scope: ParentNode = container): HTMLButtonElement {
  const exact = allButtons(scope).find((el) => normalizeText(el) === label);
  if (exact) return exact;
  const partial = allButtons(scope).find((el) => normalizeText(el).includes(label));
  if (partial) return partial;
  throw new Error(`找不到按钮：${label}`);
}

function tabByLabel(label: string): HTMLButtonElement {
  const tab = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((el) =>
    normalizeText(el).includes(label),
  );
  if (!tab) throw new Error(`找不到 Tab：${label}`);
  return tab;
}

function card(templateId: number): HTMLElement {
  const el = container.querySelector<HTMLElement>(`article[data-template-id="${templateId}"]`);
  if (!el) throw new Error(`找不到模板卡片：${templateId}`);
  return el;
}

function field<T extends HTMLInputElement | HTMLTextAreaElement>(selector: string): T {
  const el = container.querySelector<T>(selector);
  if (!el) throw new Error(`找不到输入控件：${selector}`);
  return el;
}

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
  await settle();
}

async function setField(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const proto =
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [] }));
  vi.mocked(pptTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [] }));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('模板中心 - 笔记模板', () => {
  it('renders heading, tabs and template cards with safe previews for legacy structures', async () => {
    const templates = [
      makeTemplate({
        id: 1,
        name: '会议纪要模板',
        category: '工作',
        content_structure: { content: '# 会议纪要\n\n- 议题' },
        updated_at: '2026-12-18T12:00:00',
      }),
      makeTemplate({
        id: 2,
        name: '读书笔记模板',
        category: null,
        content_structure: { markdown: '## 摘录\n\n- 金句' },
      }),
      makeTemplate({
        id: 3,
        name: '旧版结构模板',
        content_structure: { title: '旧模板', outline: ['一', '二'] },
      }),
      makeTemplate({ id: 4, name: '空模板', content_structure: null }),
    ];
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates }));

    await mount();

    expect(container.querySelector('h1')?.textContent).toBe('模板中心');
    expect(container.textContent).toContain('集中管理笔记模板与 PPT 模板');

    const noteTab = tabByLabel('笔记模板');
    const pptTab = tabByLabel('PPT 模板');
    expect(noteTab.getAttribute('aria-selected')).toBe('true');
    expect(pptTab.getAttribute('aria-selected')).toBe('false');
    expect(noteTab.getAttribute('tabindex')).toBe('0');
    expect(pptTab.getAttribute('tabindex')).toBe('-1');

    expect(container.textContent).toContain('共 4 个模板');
    expect(card(1).textContent).toContain('会议纪要模板');
    expect(card(1).textContent).toContain('工作');
    expect(card(1).textContent).toContain('# 会议纪要');
    expect(card(1).textContent).toContain('更新于 2026-12-18');
    expect(card(2).textContent).toContain('## 摘录');
    expect(card(2).textContent).toContain('未分类');
    expect(card(3).textContent).toContain('"outline"');
    expect(card(4).textContent).toContain('暂无正文预览');

    expect(noteTemplatesApi.list).toHaveBeenCalledTimes(1);
    expect(pptTemplatesApi.list).not.toHaveBeenCalled();
  });

  it('shows a loading state while templates are pending', async () => {
    vi.mocked(noteTemplatesApi.list).mockReturnValue(new Promise<never>(() => {}));

    await mount();

    expect(container.textContent).toContain('正在加载模板…');
    expect(container.querySelector('[role="tabpanel"]')?.getAttribute('aria-busy')).toBe('true');
  });

  it('shows the backend error message when loading fails and retries on demand', async () => {
    const recovered = makeTemplate({ id: 11, name: '重试后的模板' });
    vi.mocked(noteTemplatesApi.list)
      .mockRejectedValueOnce({ response: { data: { message: '模板服务暂时不可用' } } })
      .mockResolvedValue(apiResponse({ templates: [recovered] }));

    await mount();

    expect(container.textContent).toContain('模板列表加载失败');
    expect(container.textContent).toContain('模板服务暂时不可用');

    await click(findButton('重新加载'));

    expect(noteTemplatesApi.list).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('重试后的模板');
    expect(container.textContent).not.toContain('模板列表加载失败');
  });

  it('creates a template with trimmed fields and Markdown content, then refreshes the list', async () => {
    const created = makeTemplate({
      id: 21,
      name: '周报模板',
      category: '工作',
      content_structure: { content: '# 周报\n\n## 本周进展' },
    });
    vi.mocked(noteTemplatesApi.list)
      .mockResolvedValueOnce(apiResponse({ templates: [] }))
      .mockResolvedValue(apiResponse({ templates: [created] }));
    vi.mocked(noteTemplatesApi.create).mockResolvedValue(apiResponse(created));

    await mount();
    expect(container.textContent).toContain('还没有笔记模板');

    await click(findButton('新建模板'));
    expect(container.querySelector('#template-form-title')?.textContent).toBe('新建笔记模板');
    await setField(field<HTMLInputElement>('#template-name'), '  周报模板  ');
    await setField(field<HTMLInputElement>('#template-category'), '  工作  ');
    await setField(field<HTMLTextAreaElement>('#template-markdown'), '# 周报\n\n## 本周进展');
    await click(findButton('创建模板'));

    expect(noteTemplatesApi.create).toHaveBeenCalledTimes(1);
    expect(noteTemplatesApi.create).toHaveBeenCalledWith({
      name: '周报模板',
      category: '工作',
      content_structure: { content: '# 周报\n\n## 本周进展' },
    });
    expect(noteTemplatesApi.list).toHaveBeenCalledTimes(2);
    expect(container.querySelector('#template-name')).toBeNull();
    expect(container.textContent).toContain('模板「周报模板」创建成功');
    expect(card(21).textContent).toContain('周报模板');
    expect(card(21).textContent).toContain('# 周报');
  });

  it('requires a name and omits an empty category when creating', async () => {
    const created = makeTemplate({ id: 22, name: '无分类模板', content_structure: { content: '正文' } });
    vi.mocked(noteTemplatesApi.list)
      .mockResolvedValueOnce(apiResponse({ templates: [] }))
      .mockResolvedValue(apiResponse({ templates: [created] }));
    vi.mocked(noteTemplatesApi.create).mockResolvedValue(apiResponse(created));

    await mount();
    await click(findButton('新建模板'));
    await click(findButton('创建模板'));

    expect(noteTemplatesApi.create).not.toHaveBeenCalled();
    expect(container.textContent).toContain('请输入模板名称');
    expect(field<HTMLInputElement>('#template-name').getAttribute('aria-invalid')).toBe('true');

    await setField(field<HTMLInputElement>('#template-name'), '无分类模板');
    await setField(field<HTMLTextAreaElement>('#template-markdown'), '正文');
    await click(findButton('创建模板'));

    expect(noteTemplatesApi.create).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(noteTemplatesApi.create).mock.calls[0][0];
    expect(payload.name).toBe('无分类模板');
    expect(payload.category).toBeUndefined();
    expect(payload.content_structure).toEqual({ content: '正文' });
    expect(container.textContent).toContain('模板「无分类模板」创建成功');
  });

  it('prefers the backend message when creating fails and keeps the form open', async () => {
    vi.mocked(noteTemplatesApi.create).mockRejectedValue({
      response: { data: { message: '同名模板已存在' } },
    });

    await mount();
    await click(findButton('新建模板'));
    await setField(field<HTMLInputElement>('#template-name'), '重复模板');
    await click(findButton('创建模板'));

    expect(noteTemplatesApi.create).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('同名模板已存在');
    expect(field<HTMLInputElement>('#template-name').value).toBe('重复模板');
    expect(container.textContent).not.toContain('创建成功');
    expect(noteTemplatesApi.list).toHaveBeenCalledTimes(1);
  });

  it('edits name, category and Markdown via noteTemplatesApi.update', async () => {
    const original = makeTemplate({
      id: 31,
      name: '原始模板',
      category: '旧分类',
      content_structure: { content: '# 原始正文' },
    });
    const updated = makeTemplate({
      id: 31,
      name: '更新后的模板',
      category: '新分类',
      content_structure: { content: '## 新正文' },
    });
    vi.mocked(noteTemplatesApi.list)
      .mockResolvedValueOnce(apiResponse({ templates: [original] }))
      .mockResolvedValue(apiResponse({ templates: [updated] }));
    vi.mocked(noteTemplatesApi.update).mockResolvedValue(apiResponse(updated));

    await mount();
    await click(findButton('编辑', card(31)));

    expect(container.querySelector('#template-form-title')?.textContent).toBe('编辑笔记模板');
    expect(field<HTMLInputElement>('#template-name').value).toBe('原始模板');
    expect(field<HTMLInputElement>('#template-category').value).toBe('旧分类');
    expect(field<HTMLTextAreaElement>('#template-markdown').value).toBe('# 原始正文');

    await setField(field<HTMLInputElement>('#template-name'), '更新后的模板');
    await setField(field<HTMLInputElement>('#template-category'), '新分类');
    await setField(field<HTMLTextAreaElement>('#template-markdown'), '## 新正文');
    await click(findButton('保存修改'));

    expect(noteTemplatesApi.update).toHaveBeenCalledTimes(1);
    expect(noteTemplatesApi.update).toHaveBeenCalledWith(31, {
      name: '更新后的模板',
      category: '新分类',
      content_structure: { content: '## 新正文' },
    });
    expect(noteTemplatesApi.list).toHaveBeenCalledTimes(2);
    expect(container.querySelector('#template-name')).toBeNull();
    expect(container.textContent).toContain('模板「更新后的模板」更新成功');
    expect(card(31).textContent).toContain('更新后的模板');
    expect(card(31).textContent).toContain('## 新正文');
  });

  it('opens a legacy structured template for editing without crashing', async () => {
    const legacy = makeTemplate({
      id: 32,
      name: '旧结构模板',
      content_structure: { title: '旧模板', outline: ['一'] },
    });
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [legacy] }));

    await mount();
    await click(findButton('编辑', card(32)));

    expect(container.textContent).toContain('该模板为旧版结构');
    expect(field<HTMLTextAreaElement>('#template-markdown').value).toContain('"outline"');
  });

  it('requires inline confirmation before deleting a template', async () => {
    const target = makeTemplate({ id: 41, name: '待删除模板' });
    const kept = makeTemplate({ id: 42, name: '保留模板' });
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(
      apiResponse({ templates: [target, kept] }),
    );
    vi.mocked(noteTemplatesApi.delete).mockResolvedValue(apiResponse(null));

    await mount();

    await click(findButton('删除', card(41)));
    expect(noteTemplatesApi.delete).not.toHaveBeenCalled();
    expect(card(41).textContent).toContain('确定删除模板「待删除模板」吗？删除后不可恢复。');

    await click(findButton('取消', card(41)));
    expect(noteTemplatesApi.delete).not.toHaveBeenCalled();
    expect(card(41).textContent).not.toContain('确定删除模板');

    await click(findButton('删除', card(41)));
    await click(findButton('确认删除', card(41)));

    expect(noteTemplatesApi.delete).toHaveBeenCalledWith(41);
    expect(container.querySelector('article[data-template-id="41"]')).toBeNull();
    expect(card(42).textContent).toContain('保留模板');
    expect(container.textContent).toContain('模板「待删除模板」已删除');
  });

  it('creates a note from a template and navigates to /notes/:id', async () => {
    const template = makeTemplate({
      id: 51,
      name: '会议纪要模板',
      content_structure: { content: '# 会议纪要\n\n- 议题' },
    });
    const note = makeNote({
      id: 'note-123',
      title: '会议纪要模板',
      content: '# 会议纪要\n\n- 议题',
    });
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [template] }));
    vi.mocked(notesApi.create).mockResolvedValue(apiResponse(note));

    await mount();
    await click(findButton('使用模板', card(51)));

    expect(notesApi.create).toHaveBeenCalledTimes(1);
    expect(notesApi.create).toHaveBeenCalledWith({
      title: '会议纪要模板',
      content: '# 会议纪要\n\n- 议题',
    });
    expect(container.querySelector('[data-route-probe]')?.textContent).toBe('/notes/note-123');
    expect(container.querySelector('h1')).toBeNull();
  });

  const fallbackCases: Array<{
    label: string;
    structure: NoteTemplate['content_structure'];
    expected: string;
  }> = [
    {
      label: 'legacy markdown field',
      structure: { markdown: '## 旧字段正文' },
      expected: '## 旧字段正文',
    },
    {
      label: 'unknown structure as JSON',
      structure: { outline: ['一', '二'] },
      expected: JSON.stringify({ outline: ['一', '二'] }, null, 2),
    },
    { label: 'empty structure', structure: null, expected: '' },
  ];

  it.each(fallbackCases)('extracts $label safely when using a template', async ({
    structure,
    expected,
  }) => {
    const template = makeTemplate({ id: 61, name: '兼容模板', content_structure: structure });
    const note = makeNote({ id: 'note-legacy' });
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [template] }));
    vi.mocked(notesApi.create).mockResolvedValue(apiResponse(note));

    await mount();
    await click(findButton('使用模板', card(61)));

    expect(notesApi.create).toHaveBeenCalledWith({ title: '兼容模板', content: expected });
    expect(container.querySelector('[data-route-probe]')?.textContent).toBe('/notes/note-legacy');
  });

  it('shows the backend message when using a template fails and keeps the card usable', async () => {
    const template = makeTemplate({ id: 91, name: '失败模板' });
    vi.mocked(noteTemplatesApi.list).mockResolvedValue(apiResponse({ templates: [template] }));
    vi.mocked(notesApi.create).mockRejectedValue({
      response: { data: { message: '笔记数量已达上限' } },
    });

    await mount();
    await click(findButton('使用模板', card(91)));

    expect(container.textContent).toContain('笔记数量已达上限');
    expect(container.querySelector('[data-route-probe]')).toBeNull();
    expect(card(91).textContent).toContain('失败模板');
    expect(findButton('使用模板', card(91)).disabled).toBe(false);
  });
});

describe('模板中心 - PPT 模板 Tab', () => {
  const pptTemplates = [
    { id: 81, name: '待删除 PPT 模板', file_size: 1024, created_at: '2026-12-10T12:00:00' },
    { id: 82, name: '保留 PPT 模板', file_size: 2048, created_at: '2026-12-11T12:00:00' },
  ];

  it('switches to the PPT tab and renders the embedded template page without a duplicate heading', async () => {
    vi.mocked(pptTemplatesApi.list).mockResolvedValue(apiResponse({ templates: pptTemplates }));

    await mount();
    expect(pptTemplatesApi.list).not.toHaveBeenCalled();

    await click(tabByLabel('PPT 模板'));

    expect(tabByLabel('笔记模板').getAttribute('aria-selected')).toBe('false');
    expect(tabByLabel('PPT 模板').getAttribute('aria-selected')).toBe('true');
    expect(pptTemplatesApi.list).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')?.textContent).toBe('模板中心');
    expect(container.querySelector('.max-w-3xl')).toBeNull();
    expect(container.textContent).toContain('上传自己的 .pptx 模板后');
    expect(container.textContent).toContain('待删除 PPT 模板');
    expect(findButton('上传 .pptx')).toBeDefined();

    await click(tabByLabel('笔记模板'));
    expect(tabByLabel('笔记模板').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('#template-panel-notes')).not.toBeNull();
    expect(container.querySelector('#template-panel-ppt')).toBeNull();
  });

  it('supports keyboard navigation between tabs with roving tabindex', async () => {
    await mount();
    const noteTab = tabByLabel('笔记模板');
    noteTab.focus();
    expect(document.activeElement).toBe(noteTab);

    await act(async () => {
      noteTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await settle();

    expect(tabByLabel('PPT 模板').getAttribute('aria-selected')).toBe('true');
    expect(tabByLabel('PPT 模板').getAttribute('tabindex')).toBe('0');
    expect(tabByLabel('笔记模板').getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(tabByLabel('PPT 模板'));
    expect(pptTemplatesApi.list).toHaveBeenCalledTimes(1);

    await act(async () => {
      tabByLabel('PPT 模板').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
      );
    });
    await settle();

    expect(tabByLabel('笔记模板').getAttribute('aria-selected')).toBe('true');
    expect(tabByLabel('笔记模板').getAttribute('tabindex')).toBe('0');
    expect(document.activeElement).toBe(tabByLabel('笔记模板'));
  });

  it('keeps PPT template list and confirmed delete behavior inside the embedded tab', async () => {
    vi.mocked(pptTemplatesApi.list).mockResolvedValue(apiResponse({ templates: pptTemplates }));
    vi.mocked(pptTemplatesApi.remove).mockResolvedValue(apiResponse(null));
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    await mount();
    await click(tabByLabel('PPT 模板'));

    const targetButton = [...container.querySelectorAll('button')].find(
      (button) =>
        normalizeText(button) === '删除' &&
        button.parentElement?.textContent?.includes('待删除 PPT 模板'),
    ) as HTMLButtonElement | undefined;
    expect(targetButton).toBeDefined();

    await click(targetButton!);

    expect(confirmSpy).toHaveBeenCalledWith('确定删除模板「待删除 PPT 模板」吗？删除后不可恢复。');
    expect(pptTemplatesApi.remove).toHaveBeenCalledWith(81);
    expect(
      [...container.querySelectorAll('button')].some(
        (button) =>
          normalizeText(button) === '删除' &&
          button.parentElement?.textContent?.includes('待删除 PPT 模板'),
      ),
    ).toBe(false);
    expect(container.textContent).toContain('保留 PPT 模板');
    expect(container.textContent).toContain('模板「待删除 PPT 模板」已删除');
  });
});
