/**
 * 工作台全局侧边栏（语雀式信息架构）
 *
 * 桌面端常驻 232px；移动端由 MainLayout 放入抽屉。
 * 负责：品牌、搜索、新建菜单、主导航、更多入口、用户菜单、主题切换。
 */

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  House, Sparkles, FileText, LibraryBig, BookOpenCheck, LayoutTemplate,
  Brain, BarChart3, Trash2, Cpu, Info, Plus, Search, ChevronDown, ChevronUp,
  User, LogOut, Sun, Moon, X, MoreHorizontal, FilePlus2, Settings,
} from 'lucide-react';
import { useUserStore } from '../../stores/useUserStore';
import { useThemeStore } from '../../stores/useThemeStore';
import { authApi } from '../../api/auth';

interface NavItem {
  key: string;
  to: string;
  label: string;
  icon: React.ElementType;
  active: (pathname: string) => boolean;
}

const primaryItems: NavItem[] = [
  { key: 'start', to: '/start', label: '开始', icon: House, active: (p) => p === '/' || p.startsWith('/start') },
  { key: 'ai-writing', to: '/ai-writing', label: 'AI 写作', icon: Sparkles, active: (p) => p.startsWith('/ai-writing') },
  { key: 'notes', to: '/notes', label: '文档', icon: FileText, active: (p) => p.startsWith('/notes') },
  { key: 'knowledge', to: '/knowledge', label: '知识库', icon: LibraryBig, active: (p) => p.startsWith('/knowledge') },
  { key: 'review', to: '/review', label: '今日回顾', icon: BookOpenCheck, active: (p) => p.startsWith('/review') },
  {
    key: 'templates', to: '/templates', label: '模板中心', icon: LayoutTemplate,
    active: (p) => p.startsWith('/templates') || p.startsWith('/ppt-templates'),
  },
];

const moreItems: NavItem[] = [
  { key: 'memory', to: '/memory', label: '个人记忆', icon: Brain, active: (p) => p.startsWith('/memory') },
  { key: 'usage', to: '/usage', label: '用量与成本', icon: BarChart3, active: (p) => p.startsWith('/usage') },
  { key: 'recycle', to: '/recycle-bin', label: '回收站', icon: Trash2, active: (p) => p.startsWith('/recycle-bin') },
  { key: 'model-config', to: '/model-config', label: '模型配置', icon: Cpu, active: (p) => p.startsWith('/model-config') },
  { key: 'about', to: '/about', label: '关于云尚', icon: Info, active: (p) => p.startsWith('/about') },
];

interface GlobalSidebarProps {
  onSearch: () => void;
  onNavigate?: () => void;
  onClose?: () => void;
  variant?: 'desktop' | 'mobile';
}

export default function GlobalSidebar({
  onSearch,
  onNavigate,
  onClose,
  variant = 'desktop',
}: GlobalSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const userInfo = useUserStore((s) => s.userInfo);
  const logout = useUserStore((s) => s.logout);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const pathname = location.pathname;
  const isMoreActive = moreItems.some((item) => item.active(pathname));
  const [moreOpen, setMoreOpen] = useState(isMoreActive);

  // 进入“更多”下的页面时自动展开分组
  useEffect(() => {
    if (isMoreActive) setMoreOpen(true);
  }, [isMoreActive]);

  const handleNavigate = () => {
    onNavigate?.();
  };

  const go = (to: string) => {
    onNavigate?.();
    navigate(to);
  };

  const handleLogout = async () => {
    try {
      const deviceId = localStorage.getItem('device_id') || undefined;
      await authApi.logout(deviceId);
    } catch {
      // 即使后端失败也清除本地状态
    }
    logout();
    onNavigate?.();
    navigate('/login');
  };

  const displayName = userInfo?.username || '用户';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-[var(--color-border)] ${
        variant === 'mobile' ? 'w-[272px] max-w-[86vw]' : 'w-[232px]'
      }`}
      style={{ background: 'var(--color-sidebar-bg)' }}
      aria-label="全局导航"
    >
      {/* 品牌区 */}
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link
          to="/start"
          onClick={handleNavigate}
          className="wb-focus group flex items-center gap-2.5 rounded-lg"
          aria-label="云尚 首页"
        >
          <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
          <div className="min-w-0">
            <span className="block text-[17px] font-bold leading-5 tracking-tight text-[var(--color-text)]">
              云尚
            </span>
            <span className="block text-[10px] leading-3 tracking-[0.08em] text-[var(--color-text-tertiary)]">
              笔记 · AI 写作
            </span>
          </div>
        </Link>
        {variant === 'mobile' && (
          <button
            type="button"
            onClick={onClose}
            className="wb-focus flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
            aria-label="关闭导航"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* 搜索 + 新建 */}
      <div className="flex items-center gap-2 px-3 pb-3 pt-2">
        <button
          type="button"
          onClick={onSearch}
          className="wb-focus flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-[var(--color-text-tertiary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text-secondary)]"
          style={{ background: 'var(--color-search-bg)' }}
          aria-label="搜索笔记、知识库、对话"
        >
          <Search size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">搜索</span>
          <kbd className="hidden shrink-0 rounded border border-[var(--color-border)] bg-[var(--color-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-tertiary)] sm:inline">
            Ctrl K
          </kbd>
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="wb-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-sm transition-colors hover:bg-[var(--color-accent-hover)]"
              aria-label="新建"
              title="新建"
            >
              <Plus size={18} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="bottom"
              align="end"
              sideOffset={6}
              className="wb-menu-content"
            >
              <DropdownMenu.Item className="wb-menu-item" onSelect={() => go('/notes/new')}>
                <FilePlus2 size={15} className="text-[var(--color-text-tertiary)]" />
                新建文档
              </DropdownMenu.Item>
              <DropdownMenu.Item className="wb-menu-item" onSelect={() => go('/knowledge')}>
                <LibraryBig size={15} className="text-[var(--color-text-tertiary)]" />
                新建知识库
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="wb-menu-separator" />
              <DropdownMenu.Item className="wb-menu-item" onSelect={() => go('/ai-writing?new=1')}>
                <Sparkles size={15} className="text-[var(--color-accent)]" />
                和 AI 一起写作
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {/* 导航区 */}
      <nav className="wb-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3" aria-label="主导航">
        <p className="px-2 pb-1 pt-1 text-[11px] font-medium tracking-[0.08em] text-[var(--color-text-tertiary)]">
          工作台
        </p>
        <div className="space-y-0.5">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.active(pathname);
            return (
              <Link
                key={item.key}
                to={item.to}
                onClick={handleNavigate}
                data-active={isActive}
                aria-current={isActive ? 'page' : undefined}
                className="wb-nav-item wb-focus"
              >
                <Icon size={17} strokeWidth={1.9} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-4 border-t border-[var(--color-border)] pt-3">
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            className="wb-nav-item wb-focus"
            aria-expanded={moreOpen}
            aria-controls="sidebar-more-items"
          >
            <MoreHorizontal size={17} strokeWidth={1.9} className="shrink-0" />
            <span className="flex-1 text-left">更多</span>
            {moreOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {moreOpen && (
            <div id="sidebar-more-items" className="mt-0.5 space-y-0.5">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.active(pathname);
                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    onClick={handleNavigate}
                    data-active={isActive}
                    aria-current={isActive ? 'page' : undefined}
                    className="wb-nav-item wb-focus pl-3.5"
                  >
                    <Icon size={16} strokeWidth={1.9} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* 底部：用户 + 主题 */}
      <div className="shrink-0 border-t border-[var(--color-border)] p-2.5">
        <div className="flex items-center gap-1.5">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="wb-focus flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[var(--color-surface-alt)]"
                aria-label="用户菜单"
              >
                {userInfo?.avatar ? (
                  <img
                    src={userInfo.avatar}
                    alt=""
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-bg)] text-xs font-semibold text-[var(--color-accent)]">
                    {avatarInitial}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-5 text-[var(--color-text)]">
                    {displayName}
                  </span>
                  <span className="block truncate text-[11px] leading-4 text-[var(--color-text-tertiary)]">
                    个人空间
                  </span>
                </span>
                <ChevronUp size={14} className="shrink-0 text-[var(--color-text-tertiary)]" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                side="top"
                align="start"
                sideOffset={8}
                className="wb-menu-content w-[220px]"
              >
                <div className="px-2.5 pb-2 pt-1.5">
                  <p className="truncate text-sm font-medium text-[var(--color-text)]">{displayName}</p>
                  {userInfo?.email && (
                    <p className="truncate text-xs text-[var(--color-text-tertiary)]">{userInfo.email}</p>
                  )}
                </div>
                <DropdownMenu.Separator className="wb-menu-separator" />
                <DropdownMenu.Item className="wb-menu-item" onSelect={() => go('/profile')}>
                  <User size={15} className="text-[var(--color-text-tertiary)]" />
                  个人信息
                </DropdownMenu.Item>
                <DropdownMenu.Item className="wb-menu-item" onSelect={() => go('/settings')}>
                  <Settings size={15} className="text-[var(--color-text-tertiary)]" />
                  设置
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="wb-menu-separator" />
                <DropdownMenu.Item
                  className="wb-menu-item"
                  data-danger="true"
                  onSelect={() => { void handleLogout(); }}
                >
                  <LogOut size={15} />
                  退出登录
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <button
            type="button"
            onClick={toggleTheme}
            className="wb-focus flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
            aria-label={theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'}
            title={theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>
    </aside>
  );
}
