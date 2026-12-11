/**
 * 开始工作台
 *
 * 语雀式首页：快捷入口卡片 + 最近文档列表。
 * - 入口只映射项目真实能力（不放置 Board/逛逛/点赞评论等无后端入口）；
 * - 文档列表支持最近编辑 / 已置顶、分类筛选、置顶切换；
 * - 文档数据来自 notesApi.list，分类来自 categoryApi.getTree。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowRight, BookOpenCheck, Brain, FilePlus2, FileText, LayoutTemplate,
  LibraryBig, Pin, RefreshCw, Sparkles,
} from 'lucide-react';
import { notesApi } from '../api/notes';
import { categoryApi } from '../api/category';
import type { Note } from '../types/api';
import type { Category } from '../types/category';
import { UNCATEGORIZED_SENTINEL } from '../types/category';

interface QuickAction {
  key: string;
  title: string;
  description: string;
  to: string;
  icon: React.ElementType;
  tone: string;
  featured?: boolean;
}

const quickActions: QuickAction[] = [
  {
    key: 'new-note',
    title: '新建文档',
    description: '从空白或模板开始记录',
    to: '/notes/new',
    icon: FilePlus2,
    tone: 'blue',
  },
  {
    key: 'ai-writing',
    title: 'AI 对话写文档',
    description: '查资料、理思路、写初稿',
    to: '/ai-writing?new=1',
    icon: Sparkles,
    tone: 'green',
    featured: true,
  },
  {
    key: 'knowledge',
    title: '新建知识库',
    description: '上传资料，构建可检索的知识库',
    to: '/knowledge',
    icon: LibraryBig,
    tone: 'teal',
  },
  {
    key: 'templates',
    title: '模板中心',
    description: '从模板开始，或管理 PPT 模板',
    to: '/templates',
    icon: LayoutTemplate,
    tone: 'violet',
  },
  {
    key: 'review',
    title: '今日回顾',
    description: '复习今天需要回顾的笔记',
    to: '/review',
    icon: BookOpenCheck,
    tone: 'amber',
  },
  {
    key: 'memory',
    title: '个人记忆',
    description: '查看 AI 记住的偏好与信息',
    to: '/memory',
    icon: Brain,
    tone: 'rose',
  },
];

interface FlatCategory {
  id: string;
  name: string;
  depth: number;
}

function flattenCategories(nodes: Category[], depth = 0, result: FlatCategory[] = []): FlatCategory[] {
  for (const node of nodes) {
    result.push({ id: node.id, name: node.name, depth });
    if (node.children?.length) flattenCategories(node.children, depth + 1, result);
  }
  return result;
}

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  if (diff >= 0 && diff < 60_000) return '刚刚';
  if (diff >= 0 && diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff >= 0 && diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff >= 0 && diff < 2 * 86_400_000) return '昨天';
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (date.getFullYear() === now.getFullYear()) return `${month}月${day}日`;
  return `${date.getFullYear()}年${month}月${day}日`;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string; detail?: string } } };
  return e?.response?.data?.message || e?.response?.data?.detail || fallback;
}

export default function Start() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'recent' | 'pinned'>('recent');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [categories, setCategories] = useState<FlatCategory[]>([]);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const loadRequestRef = useRef(0);

  // 分类筛选数据（失败不阻塞文档列表）
  useEffect(() => {
    let cancelled = false;
    categoryApi
      .getTree()
      .then((res) => {
        if (cancelled) return;
        setCategories(flattenCategories(res.data?.data?.categories ?? []));
      })
      .catch(() => {
        // 分类加载失败时保留“全部分类”即可
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadNotes = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    setLoading(true);
    setError('');
    try {
      const params: { page: number; page_size: number; category_id?: string } = {
        page: 1,
        page_size: 60,
      };
      if (categoryId !== 'all') params.category_id = categoryId;
      const res = await notesApi.list(params);
      if (requestId !== loadRequestRef.current) return;
      const data = res.data?.data;
      const list = [...(data?.notes ?? [])].sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
      );
      setNotes(list);
      setTotal(data?.total ?? list.length);
    } catch (err) {
      if (requestId !== loadRequestRef.current) return;
      setError(extractErrorMessage(err, '文档列表加载失败，请稍后重试'));
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const visibleNotes = useMemo(
    () => (tab === 'pinned' ? notes.filter((note) => note.is_pinned) : notes),
    [notes, tab],
  );

  const categoryName = useCallback(
    (note: Note) => {
      if (note.category_id === null || note.category_id === undefined) return '未分类';
      const matched = categories.find((item) => item.id === note.category_id);
      return matched?.name ?? note.category ?? '未分类';
    },
    [categories],
  );

  const handleTogglePin = async (note: Note) => {
    if (pinningId) return;
    setPinningId(note.id);
    try {
      await notesApi.update(note.id, { is_pinned: !note.is_pinned });
      setNotes((prev) =>
        prev.map((item) => (item.id === note.id ? { ...item, is_pinned: !item.is_pinned } : item)),
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, '置顶状态更新失败，请稍后重试'));
    } finally {
      setPinningId(null);
    }
  };

  const todayLabel = useMemo(() => {
    try {
      return new Date().toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long',
      });
    } catch {
      return '';
    }
  }, []);

  return (
    <div className="min-h-full px-5 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-[1080px]">
        {/* 页头 */}
        <header className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[var(--color-text)] sm:text-[30px]">
              开始
            </h1>
            <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
              记录想法、整理知识，让 AI 帮你把内容写成文章。
            </p>
          </div>
          <span className="hidden shrink-0 pb-1 text-xs text-[var(--color-text-tertiary)] sm:block">
            {todayLabel}
          </span>
        </header>

        {/* 快捷入口 */}
        <section aria-label="快捷入口">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.key}
                  to={action.to}
                  className={`wb-card wb-card-interactive wb-focus group relative flex items-center gap-3.5 p-4 ${
                    action.featured
                      ? 'border-[color-mix(in_srgb,var(--color-accent)_28%,var(--color-border))]'
                      : ''
                  }`}
                >
                  <span className={`wb-icon-tile wb-tone-${action.tone}`}>
                    <Icon size={20} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold leading-6 text-[var(--color-text)]">
                        {action.title}
                      </span>
                      {action.featured && (
                        <span className="rounded-full bg-[var(--color-accent-bg)] px-1.5 py-0.5 text-[10px] font-medium leading-3 text-[var(--color-accent)]">
                          AI
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-xs leading-5 text-[var(--color-text-secondary)]">
                      {action.description}
                    </span>
                  </span>
                  <ArrowRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--color-text-tertiary)] opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                  />
                </Link>
              );
            })}
          </div>
        </section>

        {/* 文档 */}
        <section className="mt-9" aria-labelledby="start-docs-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h2 id="start-docs-heading" className="text-[20px] font-bold text-[var(--color-text)]">
                文档
              </h2>
              {!loading && !error && (
                <span className="text-xs text-[var(--color-text-tertiary)]">共 {total} 篇</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void loadNotes()}
                disabled={loading}
                className="wb-focus flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] disabled:opacity-50"
                aria-label="刷新文档列表"
                title="刷新"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>
              <Link
                to="/notes"
                className="wb-focus flex h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
              >
                全部文档
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* 筛选栏 */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="文档筛选"
              className="inline-flex rounded-xl bg-[var(--color-surface-alt)] p-1"
            >
              {(
                [
                  { key: 'recent', label: '最近编辑' },
                  { key: 'pinned', label: '已置顶' },
                ] as const
              ).map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.key)}
                    className={`wb-focus min-h-[34px] rounded-lg px-3.5 text-[13px] font-medium transition-all ${
                      active
                        ? 'bg-[var(--color-card)] text-[var(--color-text)] shadow-sm'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
              <span className="sr-only">按分类筛选</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="wb-focus h-9 min-w-[132px] rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 text-[13px] text-[var(--color-text)] outline-none"
                aria-label="按分类筛选文档"
              >
                <option value="all">全部分类</option>
                <option value={UNCATEGORIZED_SENTINEL}>未分类</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {'\u00A0'.repeat(item.depth * 2)}
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 文档列表 */}
          <div className="wb-card mt-4 overflow-hidden">
            {loading ? (
              <div className="divide-y divide-[var(--color-border)]" aria-busy="true" aria-live="polite">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="flex items-center gap-3 px-4 py-4">
                    <span className="h-8 w-8 animate-pulse rounded-lg bg-[var(--color-surface-alt)]" />
                    <span className="h-4 flex-1 animate-pulse rounded bg-[var(--color-surface-alt)]" />
                    <span className="hidden h-3 w-24 animate-pulse rounded bg-[var(--color-surface-alt)] sm:block" />
                  </div>
                ))}
                <span className="sr-only">正在加载文档…</span>
              </div>
            ) : error ? (
              <div className="px-5 py-10 text-center" role="alert">
                <p className="text-sm text-[var(--color-danger)]">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadNotes()}
                  className="wb-focus mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 text-sm text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-alt)]"
                >
                  <RefreshCw size={14} />
                  重新加载
                </button>
              </div>
            ) : visibleNotes.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-surface-alt)] text-[var(--color-text-tertiary)]">
                  <FileText size={22} />
                </div>
                {tab === 'pinned' ? (
                  <>
                    <p className="mt-3 text-sm font-medium text-[var(--color-text)]">还没有置顶的文档</p>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      在文档列表点击星标，即可把常用文档置顶到这里。
                    </p>
                  </>
                ) : categoryId !== 'all' ? (
                  <>
                    <p className="mt-3 text-sm font-medium text-[var(--color-text)]">这个分类下还没有文档</p>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      换一个分类看看，或者新建一篇文档。
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-sm font-medium text-[var(--color-text)]">开始第一篇文档</p>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      记录一个想法，或者让 AI 帮你整理成文章。
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Link
                        to="/notes/new"
                        className="wb-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 text-sm font-medium text-[var(--color-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)]"
                      >
                        <FilePlus2 size={15} />
                        新建文档
                      </Link>
                      <Link
                        to="/ai-writing?new=1"
                        className="wb-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3.5 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-alt)]"
                      >
                        <Sparkles size={15} className="text-[var(--color-accent)]" />
                        和 AI 一起写
                      </Link>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {visibleNotes.map((note) => (
                  <li key={note.id} className="group flex items-center gap-2 px-3 transition-colors hover:bg-[var(--color-surface-alt)] sm:px-4">
                    <Link
                      to={`/notes/${note.id}`}
                      className="wb-focus flex min-w-0 flex-1 items-center gap-3 rounded-lg py-3.5"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-alt)] text-[var(--color-text-secondary)] group-hover:bg-[var(--color-card)]">
                        <FileText size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium leading-5 text-[var(--color-text)]">
                          {note.title || '无标题文档'}
                        </span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs leading-4 text-[var(--color-text-tertiary)]">
                          <span className="truncate">{categoryName(note)}</span>
                          {note.is_pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[var(--color-accent)]">
                              <Pin size={10} />
                              置顶
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="hidden w-[108px] shrink-0 text-right text-xs text-[var(--color-text-tertiary)] sm:block">
                        {formatUpdated(note.updated_at)}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(note)}
                      disabled={pinningId === note.id}
                      className={`wb-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-all disabled:opacity-50 ${
                        note.is_pinned
                          ? 'text-[var(--color-accent)]'
                          : 'text-[var(--color-text-tertiary)] opacity-100 hover:bg-[var(--color-card)] hover:text-[var(--color-text)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
                      }`}
                      aria-label={note.is_pinned ? `取消置顶 ${note.title}` : `置顶 ${note.title}`}
                      aria-pressed={note.is_pinned}
                      title={note.is_pinned ? '取消置顶' : '置顶（收藏）'}
                    >
                      <Pin size={15} fill={note.is_pinned ? 'currentColor' : 'none'} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
