/**
 * 工作台主布局（语雀式壳层）
 *
 * 桌面端：左侧全局导航（232px）+ 内容区 + AI 助手浮层 + 全局搜索。
 * 移动端：抽屉导航 + 顶部简栏。
 * 路由守卫：未登录 → 重定向到 /login。
 *
 * AI 对话运行时由 ChatRuntimeProvider 统一持有：
 * - /ai-writing 独立页面与右侧 AI 助手浮层共享会话/消息/流式状态；
 * - 切换页面时流式请求不中断；
 * - 在 /notes 路由下，当前打开的笔记自动作为浮层上下文。
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Plus, Search, Sparkles } from 'lucide-react';
import { useUserStore } from '../stores/useUserStore';
import { ChatRuntimeProvider } from '../contexts/ChatRuntimeContext';
import GlobalSidebar from '../components/layout/GlobalSidebar';
import type { AssistantView } from '../components/layout/AIAssistantPanel';

// AI 浮层与全局搜索均为重型懒加载模块
const AIAssistantPanel = lazy(() => import('../components/layout/AIAssistantPanel'));
const GlobalSearchModal = lazy(() => import('../components/layout/GlobalSearchModal'));

const ROUTE_TITLES: { match: (pathname: string) => boolean; title: string }[] = [
  { match: (p) => p === '/' || p.startsWith('/start'), title: '开始' },
  { match: (p) => p.startsWith('/ai-writing'), title: 'AI 写作' },
  { match: (p) => p.startsWith('/notes'), title: '文档' },
  { match: (p) => p.startsWith('/knowledge'), title: '知识库' },
  { match: (p) => p.startsWith('/review'), title: '今日回顾' },
  { match: (p) => p.startsWith('/templates') || p.startsWith('/ppt-templates'), title: '模板中心' },
  { match: (p) => p.startsWith('/memory'), title: '个人记忆' },
  { match: (p) => p.startsWith('/usage'), title: '用量与成本' },
  { match: (p) => p.startsWith('/recycle-bin'), title: '回收站' },
  { match: (p) => p.startsWith('/model-config'), title: '模型配置' },
  { match: (p) => p.startsWith('/settings'), title: '设置' },
  { match: (p) => p.startsWith('/profile'), title: '个人信息' },
  { match: (p) => p.startsWith('/about'), title: '关于云尚' },
];

function WorkspaceShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const isAiWriting = pathname.startsWith('/ai-writing');
  const isStart = pathname === '/' || pathname.startsWith('/start');

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assistantVisible, setAssistantVisible] = useState(false);
  const [assistantView, setAssistantView] = useState<AssistantView>('chat');
  const [assistantMounted, setAssistantMounted] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  // 路由切换：关闭移动端导航；进入独立 AI 写作页时收起浮层
  useEffect(() => {
    setMobileNavOpen(false);
    if (isAiWriting) setAssistantVisible(false);
  }, [pathname, isAiWriting]);

  // 页面标题
  useEffect(() => {
    const matched = ROUTE_TITLES.find((item) => item.match(pathname));
    document.title = matched ? `${matched.title} · 云尚` : '云尚 · 笔记与 AI 写作';
  }, [pathname]);

  // 全局快捷键：Cmd/Ctrl+K 搜索；Escape 关闭弹层
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setGlobalSearchOpen(false);
        setAssistantVisible(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenAssistant = (view: AssistantView) => {
    setAssistantView(view);
    setAssistantVisible(true);
    setAssistantMounted(true);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
      {/* 桌面端全局侧边栏 */}
      <div className="hidden h-full md:flex">
        <GlobalSidebar onSearch={() => setGlobalSearchOpen(true)} />
      </div>

      {/* 移动端导航抽屉 */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[110] md:hidden" role="dialog" aria-modal="true" aria-label="全局导航">
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-black/35"
            aria-label="关闭导航"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 shadow-[var(--shadow-dialog)] animate-fade-in">
            <GlobalSidebar
              variant="mobile"
              onSearch={() => {
                setMobileNavOpen(false);
                setGlobalSearchOpen(true);
              }}
              onNavigate={() => setMobileNavOpen(false)}
              onClose={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      )}

      {/* 主区域 */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* 移动端顶部简栏 */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-card)] px-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="wb-focus flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
            aria-label="打开导航"
          >
            <Menu size={20} />
          </button>
          <Link to="/start" className="wb-focus flex items-center gap-2 rounded-lg" aria-label="云尚 首页">
            <img src="/favicon.svg" alt="" className="h-7 w-7 rounded-lg" />
            <span className="text-[16px] font-bold text-[var(--color-text)]">云尚</span>
          </Link>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="wb-focus flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
              aria-label="搜索"
            >
              <Search size={19} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/notes/new')}
              className="wb-focus flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-accent)] hover:bg-[var(--color-accent-bg)]"
              aria-label="新建文档"
            >
              <Plus size={20} />
            </button>
          </div>
        </header>

        <main
          className={`relative min-h-0 min-w-0 flex-1 ${
            isAiWriting ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* AI 助手浮层（首次打开后常驻挂载；在 /ai-writing 页收起） */}
      {assistantMounted && (
        <Suspense fallback={null}>
          <AIAssistantPanel
            isVisible={assistantVisible}
            view={assistantView}
            onViewChange={setAssistantView}
            onClose={() => setAssistantVisible(false)}
          />
        </Suspense>
      )}

      {/* 全局搜索 */}
      {globalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            onClose={() => setGlobalSearchOpen(false)}
          />
        </Suspense>
      )}

      {/* 非 AI 写作页：右下角 AI 助手入口（替代旧 TopBar 的入口） */}
      {!assistantVisible && !isAiWriting && !mobileNavOpen && (
        <button
          type="button"
          onClick={() => handleOpenAssistant('chat')}
          className={`wb-focus fixed bottom-5 right-5 z-[85] h-12 items-center gap-2 rounded-full bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-on-accent)] shadow-[0_8px_24px_rgba(15,157,104,0.28)] transition-all hover:-translate-y-0.5 hover:bg-[var(--color-accent-hover)] ${
            isStart ? 'hidden md:flex' : 'flex'
          }`}
          aria-label="打开 AI 助手"
          title="打开 AI 助手"
        >
          <Sparkles size={17} />
          AI 助手
        </button>
      )}
    </div>
  );
}

export default function MainLayout() {
  const isLogin = useUserStore((s) => s.isLogin);

  if (!isLogin) {
    return <Navigate to="/login" replace />;
  }

  return (
    <ChatRuntimeProvider>
      <WorkspaceShell />
    </ChatRuntimeProvider>
  );
}
