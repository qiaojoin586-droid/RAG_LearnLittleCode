/**
 * 模板中心
 *
 * 语雀式工作台：集中管理「笔记模板」与「PPT 模板」。
 * - 笔记模板：列表 / 创建 / 编辑 / 删除 / 使用模板新建笔记（复用 noteTemplatesApi、notesApi）；
 * - 正文统一保存为 content_structure.content（Markdown），读取时兼容旧模板的
 *   content_structure.markdown 与其它结构的安全降级，避免历史数据导致崩溃；
 * - PPT 模板直接复用 PPTTemplates（embedded 模式隐藏重复标题与外层宽度限制）。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CircleAlert,
  FilePlus2,
  Loader2,
  NotebookPen,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { noteTemplatesApi } from '../api/noteTemplates';
import { notesApi } from '../api/notes';
import PPTTemplates from './PPTTemplates';
import type { NoteTemplate, NoteTemplateCreate } from '../types/api';

type TabKey = 'notes' | 'ppt';

const TAB_ORDER: TabKey[] = ['notes', 'ppt'];

const TABS: Array<{ key: TabKey; label: string; Icon: LucideIcon }> = [
  { key: 'notes', label: '笔记模板', Icon: NotebookPen },
  { key: 'ppt', label: 'PPT 模板', Icon: Presentation },
];

type TemplateBodyKind = 'content' | 'markdown' | 'json' | 'empty';

interface TemplateBody {
  markdown: string;
  kind: TemplateBodyKind;
}

type FormMode = { type: 'create' } | { type: 'edit'; template: NoteTemplate };

/** 统一焦点环：键盘聚焦时清晰可见，适配白/绿与暗色主题 */
const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-card)]';

const PRIMARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 text-sm font-medium text-[var(--color-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[40px] ${FOCUS_RING}`;

const SECONDARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-alt)] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[40px] ${FOCUS_RING}`;

const COMPACT_SECONDARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-[13px] font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface-alt)] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[36px] ${FOCUS_RING}`;

const COMPACT_DANGER_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-danger)] px-3.5 text-[13px] font-medium text-[var(--color-on-accent)] transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[36px] ${FOCUS_RING}`;

const CARD_ACTION_BASE =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[36px]';

const TAB_BASE = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] px-4 text-sm font-medium transition-colors sm:min-h-[38px] ${FOCUS_RING}`;

const FIELD_CLASS = `w-full min-h-[44px] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-tertiary)] transition-colors focus-visible:border-[var(--color-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-card)] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[40px]`;

const DANGER_BANNER =
  'flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-danger)_32%,var(--color-border))] bg-[var(--color-danger-bg)] px-3 py-2.5 text-sm text-[var(--color-danger)]';

const SUCCESS_BANNER =
  'flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-accent)_28%,var(--color-border))] bg-[var(--color-accent-bg)] px-3 py-2.5 text-sm text-[var(--color-accent)]';

/** 从后端统一响应中安全读取模板列表；结构异常时返回 null（调用方决定是否提示） */
function readTemplateList(res: unknown): NoteTemplate[] | null {
  const raw = (res as { data?: { data?: { templates?: unknown } } } | null)?.data?.data?.templates;
  if (!Array.isArray(raw)) return null;
  return raw.filter((item): item is NoteTemplate => Boolean(item) && typeof item === 'object');
}

/**
 * 提取模板 Markdown 正文。
 * 优先 content_structure.content；其次兼容 content_structure.markdown；
 * 其余旧结构安全降级为 JSON 展示，空模板返回 ''。
 */
function extractTemplateBody(structure: unknown): TemplateBody {
  if (typeof structure === 'string') {
    return structure.trim()
      ? { markdown: structure, kind: 'markdown' }
      : { markdown: '', kind: 'empty' };
  }
  if (structure && typeof structure === 'object' && !Array.isArray(structure)) {
    const record = structure as Record<string, unknown>;
    if (typeof record.content === 'string') {
      return { markdown: record.content, kind: 'content' };
    }
    if (typeof record.markdown === 'string') {
      return { markdown: record.markdown, kind: 'markdown' };
    }
  }
  if (structure && typeof structure === 'object') {
    try {
      const json = JSON.stringify(structure, null, 2);
      if (json && json !== '{}' && json !== '[]') {
        return { markdown: json, kind: 'json' };
      }
    } catch {
      // 循环引用等不可序列化结构按空模板处理
    }
  }
  return { markdown: '', kind: 'empty' };
}

/** 卡片预览截断，避免超长正文撑高卡片 */
function previewText(markdown: string, limit = 180): string {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= limit) return normalized;
  return `${normalized.slice(0, limit)}…`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 错误提示优先取后端 message（其次 detail），否则回落为中文默认文案 */
function toErrorMessage(error: unknown, fallback: string): string {
  const data = (
    error as { response?: { data?: { message?: unknown; detail?: unknown } } } | null
  )?.response?.data;
  const message = data?.message;
  if (typeof message === 'string' && message.trim()) return message.trim();
  const detail = data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  return fallback;
}

export default function TemplateCenter() {
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('notes');

  // ===== 笔记模板列表 =====
  const [templates, setTemplates] = useState<NoteTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const loadSeq = useRef(0);

  // ===== 反馈提示 =====
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // ===== 表单（新建 / 编辑） =====
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [nameError, setNameError] = useState('');
  const [formError, setFormError] = useState('');
  const [legacyEditing, setLegacyEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // ===== 卡片级异步状态 =====
  const [usingId, setUsingId] = useState<number | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({ notes: null, ppt: null });

  const loadTemplates = useCallback(async (options?: { silent?: boolean }) => {
    const seq = ++loadSeq.current;
    const silent = Boolean(options?.silent);
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const res = await noteTemplatesApi.list();
      if (seq !== loadSeq.current) return;
      const list = readTemplateList(res);
      if (list) {
        setTemplates(list);
        setLoadError('');
      } else if (!silent) {
        setLoadError('模板列表数据格式异常，请稍后重试');
      }
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setLoadError(toErrorMessage(err, '模板列表加载失败，请稍后重试'));
    } finally {
      if (seq === loadSeq.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const upsertTemplate = useCallback((saved: NoteTemplate) => {
    setTemplates((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      return exists
        ? prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item))
        : [saved, ...prev];
    });
  }, []);

  // 打开新建/编辑表单后聚焦名称输入框
  useEffect(() => {
    if (formMode) nameInputRef.current?.focus();
  }, [formMode]);

  const isEditing = formMode?.type === 'edit';

  const closeForm = useCallback(() => {
    setFormMode(null);
    setNameError('');
    setFormError('');
    setLegacyEditing(false);
  }, []);

  const openCreate = useCallback(() => {
    setFormMode({ type: 'create' });
    setName('');
    setCategory('');
    setMarkdown('');
    setNameError('');
    setFormError('');
    setLegacyEditing(false);
    setActionError('');
    setNotice('');
    setConfirmingId(null);
  }, []);

  const handleNewTemplateClick = () => {
    if (formMode?.type === 'create') {
      nameInputRef.current?.focus();
      return;
    }
    openCreate();
  };

  const openEdit = (template: NoteTemplate) => {
    const body = extractTemplateBody(template.content_structure);
    setFormMode({ type: 'edit', template });
    setName(template.name ?? '');
    setCategory(template.category ?? '');
    setMarkdown(body.markdown);
    setNameError('');
    setFormError('');
    setLegacyEditing(body.kind === 'markdown' || body.kind === 'json');
    setActionError('');
    setNotice('');
    setConfirmingId(null);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: TabKey) => {
    const index = TAB_ORDER.indexOf(current);
    let next: TabKey | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = TAB_ORDER[(index + 1) % TAB_ORDER.length];
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = TAB_ORDER[(index - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    } else if (event.key === 'Home') {
      next = TAB_ORDER[0];
    } else if (event.key === 'End') {
      next = TAB_ORDER[TAB_ORDER.length - 1];
    }
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const requestDelete = (template: NoteTemplate) => {
    if (deletingId !== null) return;
    if (formMode?.type === 'edit' && formMode.template.id === template.id) closeForm();
    setConfirmingId(template.id);
    setActionError('');
    setNotice('');
  };

  const handleDelete = async (template: NoteTemplate) => {
    if (deletingId !== null) return;
    setDeletingId(template.id);
    setActionError('');
    setNotice('');
    try {
      await noteTemplatesApi.delete(template.id);
      setTemplates((prev) => prev.filter((item) => item.id !== template.id));
      setConfirmingId((prev) => (prev === template.id ? null : prev));
      if (formMode?.type === 'edit' && formMode.template.id === template.id) closeForm();
      setNotice(`模板「${template.name || '未命名模板'}」已删除`);
    } catch (err) {
      setActionError(toErrorMessage(err, '删除模板失败，请稍后重试'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleUseTemplate = async (template: NoteTemplate) => {
    if (usingId !== null) return;
    setUsingId(template.id);
    setActionError('');
    setNotice('');
    try {
      const { markdown: body } = extractTemplateBody(template.content_structure);
      const res = await notesApi.create({ title: template.name, content: body });
      const created = res?.data?.data;
      if (!created?.id) {
        setActionError('笔记已创建，但未返回笔记编号，请前往文档列表查看。');
        return;
      }
      navigate(`/notes/${created.id}`);
    } catch (err) {
      setActionError(toErrorMessage(err, '使用模板创建笔记失败，请稍后重试'));
    } finally {
      setUsingId(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    if (!trimmedName) {
      setNameError('请输入模板名称');
      nameInputRef.current?.focus();
      return;
    }
    if (trimmedName.length > 200) {
      setNameError('模板名称不能超过 200 个字符');
      nameInputRef.current?.focus();
      return;
    }
    setNameError('');
    if (trimmedCategory.length > 100) {
      setFormError('分类名称不能超过 100 个字符');
      return;
    }
    setFormError('');

    const editingTemplate = formMode?.type === 'edit' ? formMode.template : null;
    const payload: NoteTemplateCreate = {
      name: trimmedName,
      category: trimmedCategory || undefined,
      content_structure: { content: markdown },
    };

    setSaving(true);
    try {
      if (editingTemplate) {
        const res = await noteTemplatesApi.update(editingTemplate.id, payload);
        const saved = res?.data?.data;
        if (saved && typeof saved.id === 'number' && typeof saved.name === 'string') {
          upsertTemplate(saved);
        }
        closeForm();
        setNotice(`模板「${trimmedName}」更新成功`);
        await loadTemplates({ silent: true });
      } else {
        const res = await noteTemplatesApi.create(payload);
        const saved = res?.data?.data;
        if (saved && typeof saved.id === 'number' && typeof saved.name === 'string') {
          upsertTemplate(saved);
        }
        closeForm();
        setNotice(`模板「${trimmedName}」创建成功`);
        await loadTemplates({ silent: true });
      }
    } catch (err) {
      setFormError(
        toErrorMessage(err, editingTemplate ? '保存模板失败，请稍后重试' : '创建模板失败，请稍后重试'),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full px-5 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto w-full max-w-[1000px]">
        {/* 页头 */}
        <header className="mb-5 sm:mb-6">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[var(--color-text)] sm:text-[30px]">
            模板中心
          </h1>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            集中管理笔记模板与 PPT 模板，让每一次写作都有现成的起点。
          </p>
        </header>

        {/* Tab 切换（按钮 + aria-selected，支持方向键 / Home / End） */}
        <div
          role="tablist"
          aria-label="模板类型"
          className="inline-flex rounded-[12px] bg-[var(--color-surface-alt)] p-1"
        >
          {TABS.map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                id={`template-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`template-panel-${key}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(key)}
                onKeyDown={(event) => handleTabKeyDown(event, key)}
                className={`${TAB_BASE} ${
                  active
                    ? 'bg-[var(--color-card)] text-[var(--color-text)] shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'
                }`}
              >
                <Icon
                  size={15}
                  aria-hidden="true"
                  className={active ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-tertiary)]'}
                />
                {label}
              </button>
            );
          })}
        </div>

        {tab === 'notes' ? (
          <section
            id="template-panel-notes"
            role="tabpanel"
            aria-labelledby="template-tab-notes"
            aria-busy={loading}
            className="mt-5"
          >
            {/* 工具栏 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="text-[17px] font-semibold leading-6 text-[var(--color-text)]">
                  我的笔记模板
                </h2>
                {!loading && templates.length > 0 && (
                  <span className="text-xs text-[var(--color-text-tertiary)]">
                    共 {templates.length} 个模板
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void loadTemplates()}
                  disabled={loading}
                  aria-label="刷新模板列表"
                  title="刷新模板列表"
                  className={`${FOCUS_RING} flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-9`}
                >
                  <RefreshCw size={15} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
                </button>
              </div>
              <button type="button" onClick={handleNewTemplateClick} className={PRIMARY_BUTTON}>
                <Plus size={16} aria-hidden="true" />
                新建模板
              </button>
            </div>

            {/* 操作反馈 */}
            {notice && (
              <div role="status" className={`mt-3 ${SUCCESS_BANNER}`}>
                <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                <p className="min-w-0 flex-1 break-words leading-5">{notice}</p>
                <button
                  type="button"
                  onClick={() => setNotice('')}
                  aria-label="关闭成功提示"
                  className={`${FOCUS_RING} -my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-opacity hover:opacity-70 sm:h-8 sm:w-8`}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}
            {actionError && (
              <div role="alert" className={`mt-3 ${DANGER_BANNER}`}>
                <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                <p className="min-w-0 flex-1 break-words leading-5">{actionError}</p>
                <button
                  type="button"
                  onClick={() => setActionError('')}
                  aria-label="关闭错误提示"
                  className={`${FOCUS_RING} -my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-opacity hover:opacity-70 sm:h-8 sm:w-8`}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}
            {loadError && templates.length > 0 && !loading && (
              <div role="alert" className={`mt-3 ${DANGER_BANNER}`}>
                <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                <p className="min-w-0 flex-1 break-words leading-5">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadTemplates()}
                  className={`${FOCUS_RING} inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-opacity hover:opacity-80`}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  重新加载
                </button>
              </div>
            )}

            {/* 新建 / 编辑表单 */}
            {formMode && (
              <form
                onSubmit={handleSubmit}
                noValidate
                aria-labelledby="template-form-title"
                className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card)] sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2
                      id="template-form-title"
                      className="text-base font-semibold leading-6 text-[var(--color-text)]"
                    >
                      {isEditing ? '编辑笔记模板' : '新建笔记模板'}
                    </h2>
                    <p className="mt-0.5 text-xs leading-5 text-[var(--color-text-secondary)]">
                      正文使用 Markdown 编写，使用模板时会原样写入新笔记。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={saving}
                    aria-label="关闭表单"
                    className={`${FOCUS_RING} -mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-9`}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                {legacyEditing && (
                  <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-surface-alt)] px-3 py-2 text-xs leading-5 text-[var(--color-text-secondary)]">
                    该模板为旧版结构，正文已尽量读取；保存后将统一保存为 Markdown 正文。
                  </p>
                )}

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="template-name"
                      className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
                    >
                      名称{' '}
                      <span className="text-[var(--color-danger)]" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <input
                      ref={nameInputRef}
                      id="template-name"
                      name="name"
                      type="text"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        if (nameError) setNameError('');
                      }}
                      placeholder="例如：会议纪要、周报"
                      required
                      aria-required="true"
                      aria-invalid={nameError ? true : undefined}
                      aria-describedby={nameError ? 'template-name-error' : undefined}
                      maxLength={200}
                      className={FIELD_CLASS}
                    />
                    {nameError && (
                      <p
                        id="template-name-error"
                        role="alert"
                        className="mt-1.5 text-xs leading-4 text-[var(--color-danger)]"
                      >
                        {nameError}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="template-category"
                      className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
                    >
                      分类{' '}
                      <span className="font-normal text-[var(--color-text-tertiary)]">（可选）</span>
                    </label>
                    <input
                      id="template-category"
                      name="category"
                      type="text"
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      placeholder="例如：工作、学习"
                      maxLength={100}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="template-markdown"
                    className="mb-1.5 block text-sm font-medium text-[var(--color-text)]"
                  >
                    Markdown 正文
                  </label>
                  <textarea
                    id="template-markdown"
                    name="markdown"
                    value={markdown}
                    onChange={(event) => setMarkdown(event.target.value)}
                    rows={8}
                    placeholder={'# 标题\n\n## 小节\n\n- 要点一\n- 要点二'}
                    className={`${FIELD_CLASS} min-h-[176px] resize-y py-2.5 font-mono text-[13px] leading-6`}
                  />
                  <p className="mt-1.5 text-xs leading-5 text-[var(--color-text-tertiary)]">
                    支持标题、列表、引用等 Markdown 语法，暂时留空也可以稍后补充。
                  </p>
                </div>

                {formError && (
                  <div role="alert" className={`mt-3 ${DANGER_BANNER}`}>
                    <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <p className="min-w-0 flex-1 break-words leading-5">{formError}</p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={saving}
                    className={SECONDARY_BUTTON}
                  >
                    取消
                  </button>
                  <button type="submit" disabled={saving} className={PRIMARY_BUTTON}>
                    {saving ? (
                      <Loader2 size={16} aria-hidden="true" className="animate-spin" />
                    ) : isEditing ? (
                      <Pencil size={15} aria-hidden="true" />
                    ) : (
                      <Plus size={16} aria-hidden="true" />
                    )}
                    {saving ? '保存中…' : isEditing ? '保存修改' : '创建模板'}
                  </button>
                </div>
              </form>
            )}

            {/* 列表区域：loading / error / empty / list */}
            {loading ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-16 text-center"
              >
                <Loader2 size={22} aria-hidden="true" className="animate-spin text-[var(--color-accent)]" />
                <p className="mt-3 text-sm text-[var(--color-text-secondary)]">正在加载模板…</p>
              </div>
            ) : loadError && templates.length === 0 ? (
              <div
                role="alert"
                className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-12 text-center"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                  <CircleAlert size={22} aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-[var(--color-text)]">模板列表加载失败</p>
                <p className="mt-1 break-words text-xs leading-5 text-[var(--color-text-secondary)]">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadTemplates()}
                  className={`${SECONDARY_BUTTON} mt-4`}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  重新加载
                </button>
              </div>
            ) : templates.length === 0 ? (
              formMode ? null : (
                <div className="mt-4 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-card)] px-5 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-surface-alt)] text-[var(--color-text-tertiary)]">
                    <NotebookPen size={22} aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[var(--color-text)]">还没有笔记模板</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--color-text-secondary)]">
                    把常用的笔记结构保存为模板，下次写文档时一键套用。
                  </p>
                  <button type="button" onClick={openCreate} className={`${PRIMARY_BUTTON} mt-4`}>
                    <Plus size={16} aria-hidden="true" />
                    创建第一个模板
                  </button>
                </div>
              )
            ) : (
              <ul className="mt-4 grid list-none gap-3 p-0 md:grid-cols-2" aria-label="笔记模板列表">
                {templates.map((template) => {
                  const displayName = template.name || '未命名模板';
                  const body = extractTemplateBody(template.content_structure);
                  const preview = previewText(body.markdown);
                  const updated = formatDate(template.updated_at);
                  const isConfirming = confirmingId === template.id;
                  const isDeleting = deletingId === template.id;
                  const isUsing = usingId === template.id;

                  return (
                    <li key={template.id} className="min-w-0">
                      <article
                        data-template-id={template.id}
                        className="flex h-full flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--color-accent)_32%,var(--color-border))] hover:shadow-[var(--shadow-card-hover)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-5"
                      >
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
                            <NotebookPen size={17} aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3
                              className="truncate text-[15px] font-semibold leading-6 text-[var(--color-text)]"
                              title={displayName}
                            >
                              {displayName}
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-4 text-[var(--color-text-tertiary)]">
                              {template.category ? (
                                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--color-accent-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-accent)]">
                                  <Tag size={10} aria-hidden="true" />
                                  <span className="truncate">{template.category}</span>
                                </span>
                              ) : (
                                <span className="rounded-full bg-[var(--color-surface-alt)] px-2 py-0.5 text-[11px] text-[var(--color-text-tertiary)]">
                                  未分类
                                </span>
                              )}
                              {updated && <span>更新于 {updated}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-2.5">
                          {preview ? (
                            <p className="line-clamp-3 whitespace-pre-wrap break-words text-[12.5px] leading-5 text-[var(--color-text-secondary)]">
                              {preview}
                            </p>
                          ) : (
                            <p className="text-xs leading-5 text-[var(--color-text-tertiary)]">
                              暂无正文预览，点击「编辑」补充模板内容。
                            </p>
                          )}
                        </div>

                        {isConfirming ? (
                          <div
                            role="group"
                            aria-label={`确认删除模板「${displayName}」`}
                            className="mt-3 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-danger)_32%,var(--color-border))] bg-[var(--color-danger-bg)] p-3"
                          >
                            <p className="text-xs leading-5 text-[var(--color-text)]">
                              确定删除模板「{displayName}」吗？删除后不可恢复。
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmingId(null)}
                                disabled={isDeleting}
                                className={COMPACT_SECONDARY_BUTTON}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(template)}
                                disabled={isDeleting}
                                className={COMPACT_DANGER_BUTTON}
                              >
                                {isDeleting ? (
                                  <Loader2 size={14} aria-hidden="true" className="animate-spin" />
                                ) : (
                                  <Trash2 size={14} aria-hidden="true" />
                                )}
                                {isDeleting ? '删除中…' : '确认删除'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleUseTemplate(template)}
                              disabled={usingId !== null}
                              aria-label={`使用模板「${displayName}」新建笔记`}
                              className={`${CARD_ACTION_BASE} ${FOCUS_RING} bg-[var(--color-accent)] px-3.5 text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)]`}
                            >
                              {isUsing ? (
                                <Loader2 size={14} aria-hidden="true" className="animate-spin" />
                              ) : (
                                <FilePlus2 size={14} aria-hidden="true" />
                              )}
                              {isUsing ? '创建中…' : '使用模板'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(template)}
                              aria-label={`编辑模板「${displayName}」`}
                              className={`${CARD_ACTION_BASE} ${FOCUS_RING} border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]`}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              编辑
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(template)}
                              aria-label={`删除模板「${displayName}」`}
                              className={`${CARD_ACTION_BASE} ${FOCUS_RING} ml-auto px-3 text-[var(--color-text-secondary)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              删除
                            </button>
                          </div>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : (
          <section
            id="template-panel-ppt"
            role="tabpanel"
            aria-labelledby="template-tab-ppt"
            className="mt-5"
          >
            <PPTTemplates embedded />
          </section>
        )}
      </div>
    </div>
  );
}
