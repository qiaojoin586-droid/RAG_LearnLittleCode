/**
 * 路由配置
 *
 * 两种布局：
 * - AuthLayout: /login, /register（不需要登录）
 * - MainLayout: 其余页面（需要登录，含路由守卫）
 *
 * 所有页面组件使用 React.lazy() 懒加载。
 *
 * v3 工作台升级：
 * - /start 开始工作台，/ 重定向到 /start；
 * - /ai-writing 独立 AI 写作页（与右侧 AI 助手浮层共享运行时）；
 * - /templates 模板中心（笔记模板 + PPT 模板）；
 * - 旧 /chat、/sessions 路由重定向到 /ai-writing，保持旧链接可用。
 */

import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useParams } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import MainLayout from '../layouts/MainLayout';
import LoadingSkeleton from '../components/common/LoadingSkeleton';

// 懒加载页面组件
const Login = lazy(() => import('../pages/Login'));
const Register = lazy(() => import('../pages/Register'));
const Start = lazy(() => import('../pages/Start'));
const NoteList = lazy(() => import('../pages/NoteList'));
const KnowledgeBase = lazy(() => import('../pages/KnowledgeBase'));
const DailyReview = lazy(() => import('../pages/DailyReview'));
const RecycleBin = lazy(() => import('../pages/RecycleBin'));
const Profile = lazy(() => import('../pages/Profile'));
const Settings = lazy(() => import('../pages/Settings'));
const AboutUs = lazy(() => import('../pages/AboutUs'));
const PPTTemplates = lazy(() => import('../pages/PPTTemplates'));
const Usage = lazy(() => import('../pages/Usage'));
const ModelConfig = lazy(() => import('../pages/ModelConfig'));
const Memory = lazy(() => import('../pages/Memory'));
const AIWriting = lazy(() => import('../pages/AIWriting'));
const TemplateCenter = lazy(() => import('../pages/TemplateCenter'));

/** 旧 AI 路由兼容：/chat/:sessionId → /ai-writing/:sessionId */
function ChatSessionRedirect() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  return <Navigate to={sessionId ? `/ai-writing/${sessionId}` : '/ai-writing'} replace />;
}

/** 包装 Suspense */
function LazyPage({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      {children}
    </Suspense>
  );
}

/** 路由配置 */
export const routes: RouteObject[] = [
  // 认证页面（AuthLayout）
  {
    element: <AuthLayout />,
    children: [
      {
        path: '/login',
        element: <LazyPage><Login /></LazyPage>,
      },
      {
        path: '/register',
        element: <LazyPage><Register /></LazyPage>,
      },
    ],
  },
  // 主应用（MainLayout，需要登录）
  {
    element: <MainLayout />,
    children: [
      {
        path: '/',
        element: <Navigate to="/start" replace />,
      },
      {
        path: '/start',
        element: <LazyPage><Start /></LazyPage>,
      },
      {
        path: '/notes',
        element: <LazyPage><NoteList /></LazyPage>,
      },
      // v2：笔记详情内联化 —— /notes/new、/notes/:id 均渲染三栏页
      //（NoteList 通过 URL 参数同步右侧详情区选中态，无全屏跳转）
      {
        path: '/notes/new',
        element: <LazyPage><NoteList /></LazyPage>,
      },
      {
        path: '/notes/:id',
        element: <LazyPage><NoteList /></LazyPage>,
      },
      // v3：独立 AI 写作页
      {
        path: '/ai-writing',
        element: <LazyPage><AIWriting /></LazyPage>,
      },
      {
        path: '/ai-writing/:sessionId',
        element: <LazyPage><AIWriting /></LazyPage>,
      },
      // 兼容旧 AI 路由：重定向到 /ai-writing
      {
        path: '/chat',
        element: <Navigate to="/ai-writing" replace />,
      },
      {
        path: '/chat/:sessionId',
        element: <ChatSessionRedirect />,
      },
      {
        path: '/sessions',
        element: <Navigate to="/ai-writing" replace />,
      },
      {
        path: '/knowledge',
        element: <LazyPage><KnowledgeBase /></LazyPage>,
      },
      {
        path: '/review',
        element: <LazyPage><DailyReview /></LazyPage>,
      },
      {
        path: '/recycle-bin',
        element: <LazyPage><RecycleBin /></LazyPage>,
      },
      {
        path: '/profile',
        element: <LazyPage><Profile /></LazyPage>,
      },
      {
        path: '/settings',
        element: <LazyPage><Settings /></LazyPage>,
      },
      {
        path: '/about',
        element: <LazyPage><AboutUs /></LazyPage>,
      },
      {
        path: '/ppt-templates',
        element: <LazyPage><PPTTemplates /></LazyPage>,
      },
      {
        path: '/templates',
        element: <LazyPage><TemplateCenter /></LazyPage>,
      },
      {
        path: '/usage',
        element: <LazyPage><Usage /></LazyPage>,
      },
      {
        path: '/model-config',
        element: <LazyPage><ModelConfig /></LazyPage>,
      },
      {
        path: '/memory',
        element: <LazyPage><Memory /></LazyPage>,
      },
    ],
  },
];
