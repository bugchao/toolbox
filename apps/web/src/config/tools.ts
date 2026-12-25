// 工具盒子 - 主配置文件
// 引入各类型工具配置，合并为统一的 TOOLS 数组

import i18n from '../i18n'
import { getToolManifestMetaByPath } from '../tooling/tool-manifests'
import { allManifests } from '../tooling/tool-manifests'
import { Home, Star, type LucideIcon } from 'lucide-react'

export type ToolMode = 'client' | 'server' | 'hybrid'

export interface ToolEntry {
  path: string
  nameKey: string
  icon: LucideIcon
  categoryKey?: string
  mode?: ToolMode
  keywords?: string[]
  i18nNamespace?: string
}

// 引入分类型工具配置
import { NETWORK_TOOLS } from './a-network-tools'
import { DEV_TOOLS } from './a-dev-tools'
import { LIFE_TOOLS } from './a-life-tools'
import { TRAVEL_TOOLS } from './a-travel-tools'
import { UTILITY_TOOLS } from './a-utility-tools'
import { AI_TOOLS } from './a-ai-tools'
import { QUERY_TOOLS } from './a-query-tools'
import { LEARNING_TOOLS } from './a-learning-tools'
import { SOCIAL_GAME_TOOLS } from './a-social-game-tools'

const _staticTools: ToolEntry[] = [
  { path: '/', nameKey: 'home', icon: Home },
  { path: '/favorites', nameKey: 'favorites', icon: Star },
  ...NETWORK_TOOLS,
  ...DEV_TOOLS,
  ...LIFE_TOOLS,
  ...TRAVEL_TOOLS,
  ...UTILITY_TOOLS,
  ...AI_TOOLS,
  ...QUERY_TOOLS,
  ...LEARNING_TOOLS,
  ...SOCIAL_GAME_TOOLS,
]

const _staticPaths = new Set(_staticTools.map((t) => t.path))

const _manifestTools: ToolEntry[] = allManifests
  .filter((m) => m.categoryKey && m.icon && !_staticPaths.has(m.path))
  .map((m) => ({
    path: m.path,
    nameKey: m.id,
    icon: m.icon as LucideIcon,
    categoryKey: m.categoryKey,
    keywords: m.keywords,
    i18nNamespace: m.namespace,
  }))

function dedupeToolsByPath(tools: ToolEntry[]): ToolEntry[] {
  const seen = new Set<string>()

  return tools.filter((tool) => {
    if (seen.has(tool.path)) {
      return false
    }

    seen.add(tool.path)
    return true
  })
}

const manifestByPath = new Map(allManifests.map(manifest => [manifest.path, manifest]))

export const TOOLS: ToolEntry[] = dedupeToolsByPath([
  ..._staticTools.map(tool => ({
    ...tool,
    i18nNamespace: manifestByPath.get(tool.path)?.namespace ?? tool.i18nNamespace,
  })),
  ..._manifestTools,
])

export const TOOLS_BY_PATH = new Map(TOOLS.map((t) => [t.path, t]))

export function getToolsForNav() {
  return TOOLS.filter((t) => t.path !== '/')
}

export function getToolByPath(path: string): ToolEntry | undefined {
  return TOOLS_BY_PATH.get(path)
}

/** 工具展示标题：优先使用 manifest meta（立即可用），回退到 i18n namespace，最后用 nav.nameKey */
export function getToolTitle(
  tool: ToolEntry,
  t: (key: string) => string
): string {
  // 1. 优先使用 manifest meta（立即可用，无需等待 i18n namespace 加载）
  const manifestMeta = getToolManifestMetaByPath(tool.path, i18n.resolvedLanguage || i18n.language)
  if (manifestMeta?.title) return manifestMeta.title
  
  // 2. 回退到 i18n namespace（如果已加载）
  if (
    tool.i18nNamespace &&
    i18n.hasLoadedNamespace(tool.i18nNamespace) &&
    i18n.exists('title', { ns: tool.i18nNamespace })
  ) {
    const translated = t(`${tool.i18nNamespace}:title`)
    if (translated !== `${tool.i18nNamespace}:title`) return translated
  }
  
  // 3. 最终回退到 nav.nameKey
  return t(tool.nameKey)
}

/** 工具展示描述：优先使用 manifest meta，回退到 i18n namespace，最后用 home.toolDesc.* */
export function getToolDescription(
  tool: ToolEntry,
  t: (key: string) => string,
  tHome: (key: string) => string
): string {
  // 1. 优先使用 manifest meta（立即可用）
  const manifestMeta = getToolManifestMetaByPath(tool.path, i18n.resolvedLanguage || i18n.language)
  if (manifestMeta?.description) return manifestMeta.description
  
  // 2. 回退到 i18n namespace（如果已加载）
  if (
    tool.i18nNamespace &&
    i18n.hasLoadedNamespace(tool.i18nNamespace) &&
    i18n.exists('description', { ns: tool.i18nNamespace })
  ) {
    const translated = t(`${tool.i18nNamespace}:description`)
    if (translated !== `${tool.i18nNamespace}:description`) return translated
  }
  
  // 3. 最终回退到 home.toolDesc.*；如果连这里都缺，返回空串而不是字面 key（避免首页露出 toolDesc.xxx）
  const descKey = tool.nameKey.replace('tools.', '')
  const fullKey = `toolDesc.${descKey}`
  const out = tHome(fullKey)
  return out === fullKey || out === descKey ? '' : out
}
