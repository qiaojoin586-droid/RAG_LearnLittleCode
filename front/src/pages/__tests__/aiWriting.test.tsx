// @vitest-environment jsdom
/**
 * AI 写作页：空状态、提示词填入、发送入口、保存回答为笔记
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/chat/MessageBubble', () => ({
  default: ({ msg }: { msg: { content: string } }) => (
    <div data-testid="mock-message">{msg.content}</div>
  ),
}));

vi.mock('../../components/chat/ToolApprovals', () => ({
  default: () => null,
}));

vi.mock('../../api/notes', () => ({
  notesApi: {
    create: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { notesApi } from '../../api/notes';
import { ChatRuntimeContext, type ChatRuntime } from '../../contexts/ChatRuntimeContext';
import type { ChatMessage, ChatSession } from '../../types/api';
import AIWriting from '../AIWriting';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

interface RuntimeOverrides {
  input?: string;
  messages?: ChatMessage[];
  sessions?: ChatSession[];
  currentSessionId?: string | null;
  effectiveNotes?: unknown[];
}

function makeRuntime(overrides: RuntimeOverrides = {}) {
  const runtime = {
    input: '',
    setInput: vi.fn(),
    isStreaming: false,
    stopStreaming: vi.fn(),
    enableThinking: false,
    setEnableThinking: vi.fn(),
    continueOnDisconnect: false,
    setContinueOnDisconnect: vi.fn(),
    thinkingText: '',
    loadingMessages: false,
    sessionsLoading: false,
    pendingAttachments: [],
    fileInputRef: { current: null },
    handleFileSelect: vi.fn(),
    removeAttachment: vi.fn(),
    selectedNotes: [],
    toggleNote: vi.fn(),
    removeNote: vi.fn(),
    selectedNoteIds: new Set<string>(),
    showNotePicker: false,
    setShowNotePicker: vi.fn(),
    autoNote: null,
    effectiveNotes: overrides.effectiveNotes ?? [],
    dismissAutoNote: vi.fn(),
    selectedTemplate: null,
    toggleTemplate: vi.fn(),
    showTemplatePicker: false,
    setShowTemplatePicker: vi.fn(),
    messages: overrides.messages ?? [],
    sessions: overrides.sessions ?? [],
    currentSessionId: overrides.currentSessionId ?? null,
    planState: {
      active: false,
      goal: '',
      steps: [],
      completedSteps: 0,
      totalSteps: 0,
      isComplete: false,
      currentTool: '',
      reflectStage: '',
      reflectRound: 0,
    },
    handleSend: vi.fn(),
    handleNewChat: vi.fn(),
    refreshSessions: vi.fn().mockResolvedValue(undefined),
    loadSession: vi.fn().mockResolvedValue(undefined),
    renameSession: vi.fn().mockResolvedValue(undefined),
    deleteSession: vi.fn().mockResolvedValue(undefined),
  };
  if (overrides.input !== undefined) runtime.input = overrides.input;
  return runtime as unknown as ChatRuntime;
}

let container: HTMLDivElement;
let root: Root;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function mount(runtime: ChatRuntime, initialPath = '/ai-writing') {
  await act(async () => {
    root.render(
      <ChatRuntimeContext.Provider value={runtime}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/ai-writing" element={<AIWriting />} />
            <Route path="/ai-writing/:sessionId" element={<AIWriting />} />
            <Route path="/notes/:id" element={<div>笔记详情页</div>} />
          </Routes>
        </MemoryRouter>
      </ChatRuntimeContext.Provider>,
    );
  });
  await flush();
}

function findButton(text: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.replace(/\s+/g, ' ').includes(text),
  );
  if (!button) throw new Error(`Button not found: ${text}`);
  return button;
}

const session: ChatSession = {
  id: 'session-1',
  title: '周报草稿',
  message_count: 2,
  created_at: '2026-12-19T08:00:00Z',
  updated_at: '2026-12-19T09:00:00Z',
};

const userMessage: ChatMessage = {
  id: 1,
  session_id: 'session-1',
  role: 'user',
  content: '帮我写一份周报',
  created_at: '2026-12-19T08:00:00Z',
};

const assistantMessage: ChatMessage = {
  id: 2,
  session_id: 'session-1',
  role: 'assistant',
  content: '# 本周周报\n\n本周完成了工作台重构。',
  created_at: '2026-12-19T08:01:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  vi.mocked(notesApi.create).mockResolvedValue({
    data: { data: { id: 'note-new', title: '周报草稿' } },
  } as never);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('AI 写作页', () => {
  it('渲染空状态与模式栏，并点击推荐提示词填入输入框', async () => {
    const runtime = makeRuntime();
    await mount(runtime);

    const text = container.textContent ?? '';
    expect(text).toContain('和 AI 一起写作');
    expect(text).toContain('默认模型');
    expect(text).toContain('多文档推理');
    expect(text).toContain('写一份周报');
    expect(runtime.refreshSessions).toHaveBeenCalled();

    await act(async () => {
      findButton('写一份周报').click();
    });

    expect(runtime.setInput).toHaveBeenCalledWith(expect.stringContaining('周报'));
  });

  it('新对话按钮调用 handleNewChat', async () => {
    const runtime = makeRuntime();
    await mount(runtime);

    await act(async () => {
      findButton('新对话').click();
    });

    expect(runtime.handleNewChat).toHaveBeenCalled();
  });

  it('输入为空时发送按钮禁用，输入后点击发送调用 handleSend', async () => {
    const emptyRuntime = makeRuntime();
    await mount(emptyRuntime);
    const disabledSend = container.querySelector<HTMLButtonElement>('button[aria-label="发送消息"]');
    expect(disabledSend?.disabled).toBe(true);
    await act(async () => root.unmount());

    root = createRoot(container);
    const runtime = makeRuntime({ input: '帮我写一份周报' });
    await mount(runtime);
    const sendButton = container.querySelector<HTMLButtonElement>('button[aria-label="发送消息"]');
    expect(sendButton?.disabled).toBe(false);

    await act(async () => {
      sendButton!.click();
    });

    expect(runtime.handleSend).toHaveBeenCalled();
  });

  it('从 URL 加载会话，并把回答保存为笔记后跳转', async () => {
    const runtime = makeRuntime({
      currentSessionId: 'session-1',
      sessions: [session],
      messages: [userMessage, assistantMessage],
    });
    await mount(runtime, '/ai-writing/session-1');

    expect(runtime.loadSession).not.toHaveBeenCalled();
    expect(container.textContent).toContain('本周完成了工作台重构');

    await act(async () => {
      findButton('保存为笔记').click();
      await Promise.resolve();
    });
    await flush();

    expect(notesApi.create).toHaveBeenCalledWith({
      title: '周报草稿',
      content: '# 本周周报\n\n本周完成了工作台重构。',
    });
    expect(container.textContent).toContain('笔记详情页');
  });

  it('URL 带 sessionId 且当前会话不同时加载历史会话', async () => {
    const runtime = makeRuntime();
    await mount(runtime, '/ai-writing/session-1');

    expect(runtime.loadSession).toHaveBeenCalledWith('session-1');
  });
});
