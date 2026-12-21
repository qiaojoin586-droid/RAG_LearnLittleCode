// @vitest-environment jsdom
/**
 * 今日回顾页：独立回顾列表、自动预览与切换联动
 *
 * 旧版列表由 SidePanel 提供；新壳层移除 SidePanel 后，
 * 列表迁入页面自身，此测试防止再次回归。
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/review', () => ({
  reviewApi: {
    getToday: vi.fn(),
    getStats: vi.fn(),
    complete: vi.fn(),
    generateQuestions: vi.fn(),
  },
}));

vi.mock('../../api/notes', () => ({
  notesApi: {
    detail: vi.fn(),
  },
}));

import '../../i18n';
import { reviewApi } from '../../api/review';
import { notesApi } from '../../api/notes';
import DailyReview from '../DailyReview';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

function findButton(text: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.replace(/\s+/g, ' ').includes(text),
  );
  if (!button) throw new Error(`Button not found: ${text}`);
  return button;
}

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  vi.mocked(reviewApi.getToday).mockResolvedValue({
    data: {
      data: {
        reviews: [
          { review_id: 11, note_id: 'note-1', note_title: '第一篇回顾', next_review_at: '2026-12-19T09:00:00Z', interval_days: 3, review_count: 1 },
          { review_id: 12, note_id: 'note-2', note_title: '第二篇回顾', next_review_at: '2026-12-19T09:00:00Z', interval_days: 1, review_count: 0 },
        ],
        count: 2,
      },
    },
  } as never);
  vi.mocked(reviewApi.getStats).mockResolvedValue({
    data: { data: { total_reviews: 10, completed_today: 1, pending_today: 2, streak_days: 3 } },
  } as never);
  vi.mocked(notesApi.detail).mockImplementation(async (id: string) => ({
    data: {
      data: {
        id,
        title: id === 'note-1' ? '第一篇回顾' : '第二篇回顾',
        content: id === 'note-1' ? '第一篇的正文内容' : '第二篇的正文内容',
      },
    },
  }) as never);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('今日回顾页', () => {
  it('渲染独立回顾列表并自动加载第一篇预览', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <DailyReview />
        </MemoryRouter>,
      );
    });
    await flush();

    const text = container.textContent ?? '';
    expect(text).toContain('第一篇回顾');
    expect(text).toContain('第二篇回顾');
    expect(text).toContain('第一篇的正文内容');
    expect(notesApi.detail).toHaveBeenCalledWith('note-1');
  });

  it('点击列表中的第二篇后切换答题与预览', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <DailyReview />
        </MemoryRouter>,
      );
    });
    await flush();

    await act(async () => {
      findButton('第二篇回顾').click();
    });
    await flush();

    expect(notesApi.detail).toHaveBeenCalledWith('note-2');
    expect(container.textContent).toContain('第二篇的正文内容');
  });
});
