/**
 * AI 写作：内置提示词预设
 *
 * 与管理员模型配置中的角色 prompt 无关，仅面向普通用户的写作快捷指令。
 * 第一阶段为前端静态预设；后续可替换为用户级提示词模板库。
 */

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  CalendarCheck, Feather, FilePlus2, Layers, LibraryBig,
  ListChecks, NotebookPen, PenLine, Search, WandSparkles,
} from 'lucide-react';

export interface PromptPreset {
  id: string;
  group: string;
  title: string;
  description: string;
  prompt: string;
  icon: React.ElementType;
}

export const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: 'weekly-report',
    group: '写作与整理',
    title: '写一份周报 / 总结',
    description: '把近期工作整理成结构清晰的周报',
    prompt: '请根据我下面的工作记录，帮我写一份结构清晰的周报，包含本周完成、问题与风险、下周计划：\n\n',
    icon: CalendarCheck,
  },
  {
    id: 'organize-article',
    group: '写作与整理',
    title: '把笔记整理成文章',
    description: '提炼标题、要点和结论，形成完整文章',
    prompt: '请把我下面提供的笔记整理成一篇结构清晰的文章，提炼标题、核心要点和结论，语言自然、避免堆砌：\n\n',
    icon: NotebookPen,
  },
  {
    id: 'outline',
    group: '写作与整理',
    title: '先列一份写作提纲',
    description: '确定结构后再开始写',
    prompt: '请围绕以下主题，先列出一份可执行的写作提纲，并说明每一部分要覆盖的要点：\n\n',
    icon: ListChecks,
  },
  {
    id: 'topic-article',
    group: '写作与整理',
    title: '写一篇主题文章',
    description: '观点清晰、有案例支撑',
    prompt: '请写一篇关于以下主题的文章，要求观点清晰、有案例或论据支撑，并在结尾给出简短总结：\n\n',
    icon: PenLine,
  },
  {
    id: 'polish',
    group: '润色与改写',
    title: '润色这段文字',
    description: '更自然、准确、简洁，保留原意',
    prompt: '请润色下面这段文字，使表达更自然、准确、简洁，保留原意，并指出主要修改点：\n\n',
    icon: WandSparkles,
  },
  {
    id: 'shorten',
    group: '润色与改写',
    title: '精简内容',
    description: '压缩篇幅，保留关键事实和结论',
    prompt: '请把下面内容精简到原来的 50% 左右，保留关键事实和结论，删除重复表达：\n\n',
    icon: Feather,
  },
  {
    id: 'expand',
    group: '润色与改写',
    title: '扩写为完整段落',
    description: '补充解释和过渡，让内容更完整',
    prompt: '请把下面这段内容扩写为完整段落，补充必要的解释、例子和过渡，但不要偏离原意：\n\n',
    icon: FilePlus2,
  },
  {
    id: 'kb-summary',
    group: '研究与问答',
    title: '总结知识库资料',
    description: '基于知识库总结关键观点并标注来源',
    prompt: '请基于我的知识库，总结关于以下主题的关键观点，按主题分类，并标注引用来源：\n\n',
    icon: LibraryBig,
  },
  {
    id: 'compare',
    group: '研究与问答',
    title: '对比多篇资料',
    description: '梳理共同点、分歧与适用场景',
    prompt: '请对比我引用的多篇资料，梳理它们的共同点、分歧和各自适用场景，最后给出结论：\n\n',
    icon: Layers,
  },
  {
    id: 'find-notes',
    group: '研究与问答',
    title: '查找并总结笔记',
    description: '在笔记库中查找相关记录并汇总',
    prompt: '帮我找一下关于以下主题的笔记，并总结其中的关键信息：\n\n',
    icon: Search,
  },
];

/** 空状态展示的推荐提示词 */
export const STARTER_PROMPTS = ['weekly-report', 'organize-article', 'outline', 'kb-summary']
  .map((id) => PROMPT_PRESETS.find((item) => item.id === id))
  .filter((item): item is PromptPreset => Boolean(item));

const GROUP_ORDER = ['写作与整理', '润色与改写', '研究与问答'];

interface PromptPresetMenuProps {
  onSelect: (preset: PromptPreset) => void;
}

export function PromptPresetMenu({ onSelect }: PromptPresetMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="wb-chip wb-focus"
          aria-label="打开提示词"
          title="提示词：快速填入写作指令"
        >
          <WandSparkles size={14} />
          提示词
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="bottom"
          align="end"
          sideOffset={8}
          className="wb-menu-content w-[320px] max-w-[calc(100vw-24px)] max-h-[min(560px,calc(100vh-120px))] overflow-y-auto wb-scroll"
        >
          <div className="px-2.5 pb-2 pt-2">
            <p className="text-[13px] font-semibold text-[var(--color-text)]">提示词</p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-tertiary)]">
              选择后填入输入框，可继续补充你的具体内容
            </p>
          </div>
          {GROUP_ORDER.map((group, groupIndex) => (
            <div key={group}>
              {groupIndex > 0 && <DropdownMenu.Separator className="wb-menu-separator" />}
              <DropdownMenu.Label className="wb-menu-label">{group}</DropdownMenu.Label>
              {PROMPT_PRESETS.filter((preset) => preset.group === group).map((preset) => {
                const Icon = preset.icon;
                return (
                  <DropdownMenu.Item
                    key={preset.id}
                    className="wb-menu-item wb-prompt-menu-item"
                    onSelect={() => onSelect(preset)}
                  >
                    <Icon size={15} className="mt-0.5 shrink-0 text-[var(--color-accent)]" />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium leading-5 text-[var(--color-text)]">
                        {preset.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-[var(--color-text-tertiary)]">
                        {preset.description}
                      </span>
                    </span>
                  </DropdownMenu.Item>
                );
              })}
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export default PromptPresetMenu;
