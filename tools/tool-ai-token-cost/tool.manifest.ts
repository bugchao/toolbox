import { defineToolManifest } from '@toolbox/tool-registry'
import { DollarSign } from 'lucide-react'

export default defineToolManifest({
  id: 'tool-ai-token-cost',
  path: '/ai-token-cost',
  namespace: 'toolAiTokenCost',
  mode: 'client',
  categoryKey: 'ai',
  icon: DollarSign,
  meta: {
    zh: { title: 'AI Token 费用计算器', description: '对比主流 AI 模型的 Token 费用' },
    en: { title: 'AI Token Cost Calculator', description: 'Compare token costs across AI models' },
  },
  loadComponent: () => import('./src/index'),
  loadMessages: {
    zh: () => import('./src/locales/zh.json'),
    en: () => import('./src/locales/en.json'),
  },
})
