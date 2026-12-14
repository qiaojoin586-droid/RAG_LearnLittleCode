/**
 * AI 写作：会话历史侧栏
 *
 * 与右侧 AI 助手历史视图共享 useSessionStore / sessionsApi；
 * 支持新对话、搜索、切换、内联重命名、内联删除确认。
 * 移动端由 AIWriting 页面以抽屉方式复用本组件。
 */

import { useMemo, useState } from 'react';
import {
  Check, MessageSquare, Pencil, Plus, RefreshCw, Search, Sparkles, Trash2, X,
} from 'lucide-react';
import type { ChatSession } from '../../types/api';

interface ChatHistorySidebarProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  loading: boolean;
  onRefresh: () => void;
  onNewChat: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onClose?: () => void;
  className?: string;
}

function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = date.getTime();
  if (time >= startOfToday) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  if (time >= startOfToday - 86_400_000) return '昨天';
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export default function ChatHistorySidebar({
  sessions,
  currentSessionId,
  loading,
  onRefresh,
  onNewChat,
  onOpen,
  onRename,
  onDelete,
  onClose,
  className = '',
}: ChatHistorySidebarProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return sessions;
    return sessions.filter((session) => session.title.toLowerCase().includes(keyword));
  }, [sessions, search]);

  const submitRename = (id: string) => {
    const title = draftTitle.trim();
    if (title) void onRename(id, title);
    setEditingId(null);
    setDraftTitle('');
  };

  return (
    <aside
      className={`flex h-full min-h-0 flex-col border-r border-[var(--color-border)] ${className}`}
      style={{ background: 'var(--color-sidebar-bg)' }}
      aria-label="AI 写作会话历史"
    >
      {/* 头部 */}
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
            <Sparkles size={15} />
          </span>
          <span className="text-[15px] font-semibold text-[var(--color-text)]">AI 写作</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="wb-focus flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
            aria-label="关闭会话历史"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* 新对话 */}
      <div className="shrink-0 px-3 pb-2">
        <button
          type="button"
          onClick={onNewChat}
          className="wb-focus flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-[13px] font-medium text-[var(--color-text)] shadow-sm transition-colors hover:border-[color-mix(in_srgb,var(--color-accent)_35%,var(--color-border))] hover:bg-[var(--color-accent-bg)] hover:text-[var(--color-accent)]"
        >
          <Plus size={16} />
          新对话
        </button>
      </div>

      {/* 搜索 */}
      <div className="shrink-0 px-3 pb-2">
        <div className="flex h-9 items-center gap-2 rounded-lg bg-[var(--color-search-bg)] px-2.5">
          <Search size={14} className="shrink-0 text-[var(--color-text-tertiary)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索历史对话"
            aria-label="搜索历史对话"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-tertiary)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="wb-focus flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-tertiary)] hover:text-[var(--color-text)]"
              aria-label="清空搜索"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 列表标题 */}
      <div className="flex shrink-0 items-center justify-between px-4 pb-1.5 pt-1">
        <span className="text-[11px] font-medium tracking-[0.06em] text-[var(--color-text-tertiary)]">
          历史记录
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="wb-focus flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-tertiary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] disabled:opacity-50"
          aria-label="刷新历史对话"
          title="刷新"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* 会话列表 */}
      <div className="wb-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {loading && sessions.length === 0 ? (
          <div className="space-y-1.5 px-1 py-1" aria-busy="true" aria-label="正在加载历史对话">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="flex flex-col gap-1.5 rounded-xl px-2.5 py-2.5">
                <span className="h-3.5 w-3/4 animate-pulse rounded bg-[var(--color-surface-alt)]" />
                <span className="h-2.5 w-16 animate-pulse rounded bg-[var(--color-surface-alt)]" />
              </div>
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="flex flex-col items-center px-3 py-10 text-center">
            <MessageSquare size={28} className="mb-2 text-[var(--color-text-tertiary)] opacity-60" />
            <p className="text-xs text-[var(--color-text-tertiary)]">
              {search ? '没有匹配的对话' : '还没有对话记录'}
            </p>
            {!search && (
              <button
                type="button"
                onClick={onNewChat}
                className="wb-focus mt-3 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-bg)]"
              >
                开始新对话
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {filteredSessions.map((session) => {
              const active = session.id === currentSessionId;
              const editing = editingId === session.id;
              const confirming = confirmId === session.id;
              return (
                <div
                  key={session.id}
                  className="wb-sidebar-session group relative"
                  data-active={active}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    {editing ? (
                      <>
                        <input
                          type="text"
                          value={draftTitle}
                          autoFocus
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              submitRename(session.id);
                            }
                            if (e.key === 'Escape') {
                              setEditingId(null);
                              setDraftTitle('');
                            }
                          }}
                          aria-label="重命名对话"
                          className="h-7 min-w-0 flex-1 rounded-md border border-[var(--color-accent)] bg-[var(--color-card)] px-2 text-[13px] text-[var(--color-text)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => submitRename(session.id)}
                          className="wb-focus flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--color-accent)] hover:bg-[var(--color-accent-bg)]"
                          aria-label="保存标题"
                          title="保存"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setDraftTitle('');
                          }}
                          className="wb-focus flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface-alt)]"
                          aria-label="取消重命名"
                          title="取消"
                        >
                          <X size={14} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (!confirming) onOpen(session.id);
                          }}
                          className="wb-focus min-w-0 flex-1 rounded-md text-left"
                        >
                          <span
                            className={`block truncate text-[13px] leading-5 ${
                              active
                                ? 'font-medium text-[var(--color-text)]'
                                : 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-text)]'
                            }`}
                            title={session.title}
                          >
                            {session.title || '未命名对话'}
                          </span>
                          <span className="mt-0.5 block text-[10px] leading-4 text-[var(--color-text-tertiary)]">
                            {formatSessionTime(session.updated_at)}
                            {session.message_count != null && ` · ${session.message_count} 条消息`}
                          </span>
                        </button>

                        {confirming ? (
                          <span className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmId(null);
                                void onDelete(session.id);
                              }}
                              className="wb-focus min-h-[28px] rounded-md bg-[var(--color-danger)] px-2 text-[11px] font-medium text-white hover:opacity-90"
                            >
                              删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="wb-focus min-h-[28px] rounded-md px-2 text-[11px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)]"
                            >
                              取消
                            </button>
                          </span>
                        ) : (
                          <span className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(session.id);
                                setDraftTitle(session.title);
                                setConfirmId(null);
                              }}
                              className="wb-focus flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-tertiary)] hover:bg-[var(--color-card)] hover:text-[var(--color-accent)]"
                              aria-label={`重命名对话 ${session.title}`}
                              title="重命名"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmId(session.id);
                              }}
                              className="wb-focus flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-tertiary)] hover:bg-[var(--color-card)] hover:text-[var(--color-danger)]"
                              aria-label={`删除对话 ${session.title}`}
                              title="删除"
                            >
                              <Trash2 size={12} />
                            </button>
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 底部提示 */}
      <div className="flex shrink-0 items-center gap-1.5 border-t border-[var(--color-border)] px-4 py-2.5 text-[11px] text-[var(--color-text-tertiary)]">
        <MessageSquare size={12} />
        对话会自动保存在历史记录中
      </div>
    </aside>
  );
}
