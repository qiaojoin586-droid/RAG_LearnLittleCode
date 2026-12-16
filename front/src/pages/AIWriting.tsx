/**
 * AI 写作（独立工作台页面）
 *
 * 语雀式布局：左侧会话历史 + 中间对话工作区。
 * - 与右侧 AI 助手浮层共享 ChatRuntime（会话/消息/流式状态）；
 * - 复用现有 SSE、MessageBubble、附件、引用笔记、PPT 模板、审批、Plan/Reflection；
 * - 新增：提示词预设、多文档推理状态、多行输入、保存回答为笔记。
 *
 * 模型与多文档范围说明（P0 范围）：
 * - 模型由管理员在模型配置中统一发布，页面只读展示“默认模型”；
 * - 知识库 RAG 自动执行，引用笔记由用户选择；多文档推理以状态徽标展示。
 */

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowUp, Brain, FilePlus2, FileText, History, Layers, LibraryBig, Paperclip,
  Presentation, Sparkles, Square, Timer, X,
} from 'lucide-react';
import { useChatRuntime } from '../contexts/ChatRuntimeContext';
import { useUserStore } from '../stores/useUserStore';
import { useSessionStore } from '../stores/useSessionStore';
import { notesApi } from '../api/notes';
import MessageBubble from '../components/chat/MessageBubble';
import AttachmentBar from '../components/chat/AttachmentBar';
import NotePicker from '../components/chat/NotePicker';
import TemplatePicker from '../components/chat/TemplatePicker';
import ToolApprovals from '../components/chat/ToolApprovals';
import ChatHistorySidebar from '../components/chat/ChatHistorySidebar';
import PromptPresetMenu, { STARTER_PROMPTS, type PromptPreset } from '../components/chat/PromptPresetMenu';

function deriveNoteTitle(sessionTitle: string | undefined, content: string): string {
  const fromSession = (sessionTitle ?? '').trim();
  if (fromSession && fromSession !== '新对话' && fromSession !== '未命名对话') {
    return fromSession.slice(0, 80);
  }
  const firstLine = content
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  const cleaned = (firstLine ?? '').replace(/^#{1,6}\s*/, '').replace(/^[-*>]\s*/, '').trim();
  return (cleaned || 'AI 写作草稿').slice(0, 60);
}

export default function AIWriting() {
  const chat = useChatRuntime();
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId?: string }>();
  const [searchParams] = useSearchParams();
  const userAvatar = useUserStore((s) => s.userInfo?.avatar);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const composingRef = useRef(false);
  const attemptedSessionRef = useRef<string | null>(null);

  const refreshSessions = chat.refreshSessions;
  const loadSession = chat.loadSession;
  const currentSessionId = chat.currentSessionId;
  const isNewRequested = searchParams.get('new') === '1';

  // 进入页面刷新历史会话
  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  // 支持 /ai-writing?new=1：从开始页“AI 对话写文档”进入时创建新会话
  useEffect(() => {
    if (isNewRequested) {
      attemptedSessionRef.current = null;
      chat.handleNewChat();
      navigate('/ai-writing', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNewRequested, navigate]);

  // URL 会话 ↔ 当前会话同步（避免 404 时重复请求）
  useEffect(() => {
    if (isNewRequested) {
      attemptedSessionRef.current = null;
      return;
    }
    if (!sessionId) {
      attemptedSessionRef.current = null;
      if (currentSessionId) {
        navigate(`/ai-writing/${encodeURIComponent(currentSessionId)}`, { replace: true });
      }
      return;
    }
    if (currentSessionId === sessionId) return;
    if (attemptedSessionRef.current === sessionId) return;
    attemptedSessionRef.current = sessionId;
    void loadSession(sessionId);
  }, [sessionId, currentSessionId, isNewRequested, loadSession, navigate]);

  // 移动端会话历史抽屉：Escape 关闭
  useEffect(() => {
    if (!historyOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyOpen]);

  // 输入框随内容自动增高
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 180);
    el.style.height = `${nextHeight}px`;
  }, [chat.input]);

  // 切换会话时恢复自动滚动
  useEffect(() => {
    shouldAutoScrollRef.current = true;
  }, [sessionId]);

  // 新消息 / 流式更新时保持滚动到底部（用户上翻时不打断阅读）
  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    const reduceMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    messagesEndRef.current?.scrollIntoView?.({
      behavior: reduceMotion || chat.isStreaming ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [chat.messages, chat.thinkingText, chat.planState.active, chat.planState.currentTool, chat.isStreaming]);

  const currentTitle = useMemo(
    () => chat.sessions.find((item) => item.id === currentSessionId)?.title,
    [chat.sessions, currentSessionId],
  );

  const lastAssistantMessage = useMemo(
    () => [...chat.messages].reverse().find((message) => message.role === 'assistant' && message.content.trim()),
    [chat.messages],
  );

  const citedCount = useMemo(
    () => chat.messages.reduce((total, message) => total + (message.citation_ids?.length ?? 0), 0),
    [chat.messages],
  );
  const multiDocActive = chat.effectiveNotes.length > 0 || citedCount > 0;
  const multiDocTitle = chat.effectiveNotes.length > 0
    ? `多文档推理：自动检索知识库，并引用 ${chat.effectiveNotes.length} 篇笔记；回答下方会展示引用来源`
    : '多文档推理：自动检索知识库；引用来源会显示在回答下方';

  const hasReadyAttachment = chat.pendingAttachments.some(
    (attachment) => attachment.status === 'done' && attachment.fileId,
  );
  const hasUploadingAttachment = chat.pendingAttachments.some(
    (attachment) => attachment.status === 'uploading',
  );
  const canSend = !chat.isStreaming
    && !hasUploadingAttachment
    && (chat.input.trim().length > 0 || hasReadyAttachment);

  const showMessageLoading = chat.loadingMessages
    || (Boolean(sessionId) && currentSessionId !== sessionId && attemptedSessionRef.current !== sessionId);

  /** 选择提示词：填入输入框并聚焦到末尾 */
  const applyPrompt = useCallback((preset: PromptPreset) => {
    chat.setInput(preset.prompt);
    window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const end = preset.prompt.length;
      try {
        el.setSelectionRange(end, end);
      } catch {
        // 某些环境不支持 setSelectionRange，忽略即可
      }
    }, 0);
  }, [chat]);

  const handleSend = useCallback(() => {
    if (!canSend) return;
    shouldAutoScrollRef.current = true;
    void chat.handleSend();
  }, [canSend, chat]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing || composingRef.current) return;
    event.preventDefault();
    handleSend();
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const handleNewChat = () => {
    setHistoryOpen(false);
    chat.handleNewChat();
    navigate('/ai-writing');
  };

  const handleOpenSession = (id: string) => {
    setHistoryOpen(false);
    if (id === currentSessionId) return;
    attemptedSessionRef.current = id;
    void chat.loadSession(id);
    navigate(`/ai-writing/${encodeURIComponent(id)}`);
  };

  const handleDeleteSession = async (id: string) => {
    await chat.deleteSession(id);
    if (sessionId === id && !useSessionStore.getState().currentSessionId) {
      navigate('/ai-writing', { replace: true });
    }
  };

  /** 将最后一条 AI 回答保存为笔记（用户显式操作，无需额外审批） */
  const handleSaveAsNote = async () => {
    if (!lastAssistantMessage || savingNote) return;
    setSavingNote(true);
    try {
      const title = deriveNoteTitle(currentTitle, lastAssistantMessage.content);
      const res = await notesApi.create({
        title,
        content: lastAssistantMessage.content,
      });
      const note = res.data?.data;
      if (!note?.id) throw new Error('保存笔记失败');
      toast.success('已保存为笔记');
      navigate(`/notes/${note.id}`);
    } catch (error) {
      const e = error as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || '保存为笔记失败，请稍后重试');
    } finally {
      setSavingNote(false);
    }
  };

  const sidebarProps = {
    sessions: chat.sessions,
    currentSessionId,
    loading: chat.sessionsLoading,
    onRefresh: () => { void chat.refreshSessions(); },
    onNewChat: handleNewChat,
    onOpen: handleOpenSession,
    onRename: chat.renameSession,
    onDelete: handleDeleteSession,
  };

  return (
    <div className="flex h-full min-h-0 bg-[var(--color-card)]">
      {/* 桌面端会话历史 */}
      <ChatHistorySidebar
        {...sidebarProps}
        className="hidden w-[280px] shrink-0 lg:flex"
      />

      {/* 移动端会话历史抽屉 */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-[105] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="会话历史"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-black/35"
            aria-label="关闭会话历史"
            onClick={() => setHistoryOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[300px] max-w-[88vw] shadow-[var(--shadow-dialog)] animate-fade-in">
            <ChatHistorySidebar
              {...sidebarProps}
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        </div>
      )}

      {/* 主对话区 */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="AI 写作对话">
        {/* 模式栏 */}
        <header className="relative flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-card)] px-14 py-2.5 sm:px-16">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="wb-focus absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] lg:hidden"
            aria-label="打开会话历史"
          >
            <History size={18} />
          </button>

          <span
            className="wb-chip wb-focus cursor-default"
            title="当前使用管理员在「模型配置」中发布的默认对话模型，暂不支持在此切换"
          >
            <Sparkles size={13} className="text-[var(--color-accent)]" />
            默认模型
          </span>

          <span
            className="wb-chip cursor-default"
            data-active={multiDocActive}
            title={multiDocTitle}
            aria-label={`多文档推理：${multiDocActive ? '已启用' : '自动模式'}`}
          >
            <Layers size={13} />
            多文档推理
            <span className="wb-dot" data-active={multiDocActive} />
          </span>

          <PromptPresetMenu onSelect={applyPrompt} />
        </header>

        {/* 消息区 / 空状态 */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="wb-scroll min-h-0 flex-1 overflow-y-auto"
          aria-live="polite"
          aria-busy={showMessageLoading || chat.isStreaming}
        >
          {showMessageLoading ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-sm text-[var(--color-text-tertiary)]">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)]" />
              正在读取对话…
            </div>
          ) : chat.messages.length === 0 ? (
            <div className="mx-auto flex min-h-full w-full max-w-[800px] flex-col items-center justify-center px-4 py-10 sm:px-6">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
                <Sparkles size={26} strokeWidth={1.8} />
              </div>
              <h1 className="mt-5 text-center text-[26px] font-bold leading-tight tracking-tight text-[var(--color-text)] sm:text-[30px]">
                和 AI 一起写作
              </h1>
              <p className="mt-2.5 max-w-[520px] text-center text-sm leading-6 text-[var(--color-text-secondary)]">
                查资料、理思路、写初稿、改文章。可以从一个想法开始，也可以引用笔记或检索知识库。
              </p>

              {/* 推荐提示词 */}
              <div className="mt-7 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((preset, index) => {
                  const Icon = preset.icon;
                  return (
                    <div
                      key={preset.id}
                      className={index >= 2 ? 'hidden sm:block' : ''}
                    >
                      <button
                        type="button"
                        onClick={() => applyPrompt(preset)}
                        className="wb-prompt-card wb-focus group h-full w-full"
                      >
                        <span className="wb-icon-tile wb-icon-tile-sm wb-tone-green">
                          <Icon size={16} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium leading-5 text-[var(--color-text)]">
                            {preset.title}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[var(--color-text-tertiary)]">
                            {preset.description}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 能力提示 */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-[var(--color-text-tertiary)]">
                <span className="inline-flex items-center gap-1.5">
                  <FileText size={12} />
                  引用笔记
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <LibraryBig size={12} />
                  检索知识库
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Presentation size={12} />
                  PPT 模板
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Brain size={12} />
                  深度思考
                </span>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[840px] px-4 py-5 sm:px-6 sm:py-6">
              <div className="space-y-5">
                {chat.messages.map((msg, idx) => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    isLast={idx === chat.messages.length - 1}
                    isStreaming={chat.isStreaming}
                    userAvatar={userAvatar}
                    plan={chat.planState}
                    thinkingText={chat.thinkingText}
                  />
                ))}
                {lastAssistantMessage && !chat.isStreaming && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveAsNote()}
                      disabled={savingNote}
                      className="wb-focus inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[color-mix(in_srgb,var(--color-accent)_32%,var(--color-border))] hover:bg-[var(--color-accent-bg)] hover:text-[var(--color-accent)] disabled:opacity-60"
                      title="把这条回答保存为一篇笔记"
                    >
                      <FilePlus2 size={13} />
                      {savingNote ? '保存中…' : '保存为笔记'}
                    </button>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* 待确认操作 */}
        {currentSessionId && (
          <div className="mx-auto w-full max-w-[840px] shrink-0 px-4 sm:px-6">
            <ToolApprovals
              key={currentSessionId}
              sessionId={currentSessionId}
              streaming={chat.isStreaming}
            />
          </div>
        )}

        {/* 输入区 */}
        <div className="wb-safe-bottom shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-5">
          <div className="mx-auto w-full max-w-[840px]">
            <div className="wb-composer p-2.5 sm:p-3">
              {/* 已引用的笔记 / 模板 / 附件标签 */}
              {(chat.effectiveNotes.length > 0 || chat.selectedTemplate) && (
                <div className="mb-1.5 flex flex-wrap gap-1.5 px-1">
                  {chat.effectiveNotes.map((note) => {
                    const isAuto = chat.autoNote?.id === note.id;
                    return (
                      <span
                        key={note.id}
                        className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[color-mix(in_srgb,var(--color-accent)_22%,var(--color-border))] bg-[var(--color-accent-bg)] px-2 py-1 text-[11px] text-[var(--color-accent)]"
                      >
                        <FileText size={11} className="shrink-0" />
                        <span className="max-w-[180px] truncate">{note.title}</span>
                        {isAuto && <span className="shrink-0 opacity-70">自动</span>}
                        <button
                          type="button"
                          onClick={() => (isAuto ? chat.dismissAutoNote() : chat.removeNote(note.id))}
                          className="wb-focus ml-0.5 rounded p-0.5 hover:opacity-70"
                          aria-label={`移除引用笔记 ${note.title}`}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    );
                  })}
                  {chat.selectedTemplate && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[color-mix(in_srgb,var(--color-accent)_22%,var(--color-border))] bg-[var(--color-accent-bg)] px-2 py-1 text-[11px] text-[var(--color-accent)]">
                      <Presentation size={11} className="shrink-0" />
                      <span className="max-w-[180px] truncate">模板：{chat.selectedTemplate.name}</span>
                      <button
                        type="button"
                        onClick={() => chat.toggleTemplate(chat.selectedTemplate!)}
                        className="wb-focus ml-0.5 rounded p-0.5 hover:opacity-70"
                        aria-label={`移除 PPT 模板 ${chat.selectedTemplate.name}`}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={chat.input}
                onChange={(e) => chat.setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onCompositionStart={() => { composingRef.current = true; }}
                onCompositionEnd={() => { composingRef.current = false; }}
                placeholder="描述你想写的内容，或直接提问…"
                rows={1}
                maxLength={10000}
                disabled={chat.isStreaming}
                aria-label="输入消息"
                className="wb-scroll max-h-[180px] min-h-[44px] w-full resize-none bg-transparent px-1.5 py-1 text-[14px] leading-6 text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-tertiary)] disabled:opacity-70"
              />

              <AttachmentBar items={chat.pendingAttachments} onRemove={chat.removeAttachment} />

              {/* 工具条 */}
              <div className="mt-1 flex items-end justify-between gap-2 px-0.5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => chat.fileInputRef.current?.click()}
                    disabled={chat.isStreaming}
                    className={`wb-focus flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:opacity-50 sm:min-h-[34px] ${
                      chat.pendingAttachments.length > 0
                        ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                    }`}
                    title="上传图片或视频（图片 ≤6，视频 ≤1）"
                    aria-label="上传附件"
                  >
                    <Paperclip size={15} />
                    <span className="hidden sm:inline">附件</span>
                  </button>
                  <input
                    ref={chat.fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    hidden
                    onChange={chat.handleFileSelect}
                  />

                  <button
                    type="button"
                    onClick={() => chat.setEnableThinking(!chat.enableThinking)}
                    aria-pressed={chat.enableThinking}
                    className={`wb-focus flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
                      chat.enableThinking
                        ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                    }`}
                    title="深度思考：质量更高，响应更慢"
                    aria-label="深度思考"
                  >
                    <Brain size={15} />
                    <span className="hidden sm:inline">深度思考</span>
                  </button>

                  <div className="relative flex items-center">
                    <button
                      type="button"
                      onClick={() => chat.setShowNotePicker((value) => !value)}
                      aria-expanded={chat.showNotePicker}
                      className={`wb-focus flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
                        chat.showNotePicker || chat.effectiveNotes.length > 0
                          ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                      }`}
                      title="引用笔记作为上下文（可多选）"
                      aria-label="引用笔记"
                    >
                      <FileText size={15} />
                      <span className="hidden sm:inline">引用笔记</span>
                      {chat.effectiveNotes.length > 0 && (
                        <span className="rounded-full bg-[var(--color-card)] px-1.5 text-[10px] font-semibold leading-4 text-[var(--color-accent)]">
                          {chat.effectiveNotes.length}
                        </span>
                      )}
                    </button>
                    <NotePicker
                      open={chat.showNotePicker}
                      onClose={() => chat.setShowNotePicker(false)}
                      selectedIds={chat.selectedNoteIds}
                      onToggle={chat.toggleNote}
                    />
                  </div>

                  <div className="relative flex items-center">
                    <button
                      type="button"
                      onClick={() => chat.setShowTemplatePicker((value) => !value)}
                      aria-expanded={chat.showTemplatePicker}
                      className={`wb-focus flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors sm:min-h-[34px] ${
                        chat.showTemplatePicker || chat.selectedTemplate
                          ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                      }`}
                      title="选择 PPT 模板"
                      aria-label="选择 PPT 模板"
                    >
                      <Presentation size={15} />
                      <span className="hidden sm:inline">PPT 模板</span>
                    </button>
                    <TemplatePicker
                      open={chat.showTemplatePicker}
                      onClose={() => chat.setShowTemplatePicker(false)}
                      selected={chat.selectedTemplate}
                      onSelect={chat.toggleTemplate}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => chat.setContinueOnDisconnect(!chat.continueOnDisconnect)}
                    disabled={chat.isStreaming}
                    aria-pressed={chat.continueOnDisconnect}
                    className={`wb-focus flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors disabled:opacity-50 sm:min-h-[34px] ${
                      chat.continueOnDisconnect
                        ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                    }`}
                    title="后台继续：断线后继续本轮对话；笔记写入和邮件发送仍需你确认"
                    aria-label="后台继续"
                  >
                    <Timer size={15} />
                    <span className="hidden sm:inline">后台继续</span>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="hidden text-[11px] text-[var(--color-text-tertiary)] xl:inline">
                    Enter 发送 · Shift+Enter 换行
                  </span>
                  {chat.isStreaming ? (
                    <button
                      type="button"
                      onClick={chat.stopStreaming}
                      className="wb-focus flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-danger)] text-white transition-opacity hover:opacity-90 sm:h-10 sm:w-10"
                      aria-label="停止生成"
                      title="停止生成"
                    >
                      <Square size={15} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={!canSend}
                      className={`wb-focus flex h-11 w-11 items-center justify-center rounded-full transition-all sm:h-10 sm:w-10 ${
                        canSend
                          ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-sm hover:bg-[var(--color-accent-hover)]'
                          : 'cursor-not-allowed bg-[var(--color-surface-alt)] text-[var(--color-text-tertiary)]'
                      }`}
                      aria-label="发送消息"
                      title={hasUploadingAttachment ? '附件正在上传，请稍候' : '发送'}
                    >
                      <ArrowUp size={18} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <p className="mt-2 text-center text-[11px] text-[var(--color-text-tertiary)]">
              AI 生成内容仅供参考，请核对重要信息后使用。
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
