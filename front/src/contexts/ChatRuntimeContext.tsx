/**
 * 全局 AI 对话运行时。
 *
 * 让右侧 AI 助手浮层与独立的 AI 写作页共享同一份会话、消息与流式状态：
 * - 页面切换时流式请求不会因组件卸载而丢失；
 * - 两个入口不会各自维护一份互相冲突的会话状态；
 * - 仅在 /notes 路由下允许“当前打开的笔记”自动作为引用上下文。
 */

import { createContext, useContext, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useChatComposer } from '../hooks/useChatComposer';

export type ChatRuntime = ReturnType<typeof useChatComposer>;

export const ChatRuntimeContext = createContext<ChatRuntime | null>(null);

export function ChatRuntimeProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const autoNoteEnabled = location.pathname.startsWith('/notes');
  const chat = useChatComposer({ autoNoteEnabled });

  return (
    <ChatRuntimeContext.Provider value={chat}>
      {children}
    </ChatRuntimeContext.Provider>
  );
}

export function useChatRuntime(): ChatRuntime {
  const runtime = useContext(ChatRuntimeContext);
  if (!runtime) {
    throw new Error('useChatRuntime must be used within a ChatRuntimeProvider');
  }
  return runtime;
}
