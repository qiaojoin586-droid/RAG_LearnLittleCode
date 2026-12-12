// @vitest-environment jsdom
/**
 * 开始工作台：快捷入口 + 最近/置顶文档 + 分类筛选 + 置顶操作
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/notes', () => ({
  notesApi: {
    list: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../../api/category', () => ({
  categoryApi: {
    getTree: vi.fn(),
  },
}));

import { notesApi } from '../../api/notes';
import { categoryApi } from '../../api/category';
import type { Note } from '../../types/api';
import Start from '../Start';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function makeNote(overrides: Partial<Note> & Pick<Note, 'id' | 'title'>): Note {
  return {
    user_id: 'user-1',
    content: '',
    tags: [],
    category: '工作',
    category_id: 'work',
    is_pinned: false,
    format: 'md',
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-19T08:00:00Z',
    ...overrides,
  };
}

const pinnedNote = makeNote({
  id: 'note-pinned',
  title: '置顶笔记',
  is_pinned: true,
  updated_at: '2026-12-19T09:00:00Z',
});

const recentNote = makeNote({
  id: 'note-recent',
  title: '最近笔记',
  is_pinned: false,
  updated_at: '2026-12-19T10:00:00Z',
});

let container: HTMLDivElement;
let root: Root;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function mount() {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <Start />
      </MemoryRouter>,
    );
  });
  await flush();
}

function findButtonByText(text: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.replace(/\s+/g, ' ').includes(text),
  );
  if (!button) throw new Error(`Button not found: ${text}`);
  return button;
}

beforeEach(() => {
  vi.resetAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  vi.mocked(notesApi.list).mockResolvedValue({
    data: { data: { notes: [recentNote, pinnedNote], total: 2, page: 1, page_size: 60 } },
  } as never);
  vi.mocked(notesApi.update).mockResolvedValue({ data: { data: recentNote } } as never);
  vi.mocked(categoryApi.getTree).mockResolvedValue({
    data: {
      data: {
        categories: [
          {
            id: 'work',
            parent_id: null,
            name: '工作',
            sort_order: 0,
            created_at: '',
            updated_at: '',
            children: [],
            note_count: 2,
          },
        ],
        uncategorized_count: 0,
      },
    },
  } as never);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('开始工作台', () => {
  it('渲染快捷入口与最近文档列表', async () => {
    await mount();

    const text = container.textContent ?? '';
    expect(text).toContain('开始');
    expect(text).toContain('新建文档');
    expect(text).toContain('AI 对话写文档');
    expect(text).toContain('模板中心');
    expect(text).toContain('最近笔记');
    expect(text).toContain('置顶笔记');
    expect(text).toContain('工作');
    expect(notesApi.list).toHaveBeenCalledWith({ page: 1, page_size: 60 });
  });

  it('切换到已置顶只展示置顶文档', async () => {
    await mount();

    await act(async () => {
      findButtonByText('已置顶').click();
    });

    const text = container.textContent ?? '';
    expect(text).toContain('置顶笔记');
    expect(text).not.toContain('最近笔记');
  });

  it('点击置顶按钮调用更新接口并更新状态', async () => {
    await mount();

    const pinButton = container.querySelector<HTMLButtonElement>('button[aria-label="置顶 最近笔记"]');
    expect(pinButton).not.toBeNull();

    await act(async () => {
      pinButton!.click();
      await Promise.resolve();
    });

    expect(notesApi.update).toHaveBeenCalledWith('note-recent', { is_pinned: true });
    expect(container.querySelector('button[aria-label="取消置顶 最近笔记"]')).not.toBeNull();
  });

  it('选择分类后按 category_id 重新请求并显示空态', async () => {
    await mount();

    vi.mocked(notesApi.list).mockResolvedValue({
      data: { data: { notes: [], total: 0, page: 1, page_size: 60 } },
    } as never);

    const select = container.querySelector<HTMLSelectElement>('select[aria-label="按分类筛选文档"]');
    expect(select).not.toBeNull();

    await act(async () => {
      select!.value = 'work';
      select!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();

    expect(notesApi.list).toHaveBeenLastCalledWith({ page: 1, page_size: 60, category_id: 'work' });
    expect(container.textContent).toContain('这个分类下还没有文档');
  });
});
