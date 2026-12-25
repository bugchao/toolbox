import { defineToolManifest } from '@toolbox/tool-registry'
import { Watch } from 'lucide-react'

export default defineToolManifest({
  id: 'tool-analog-clock',
  path: '/analog-clock',
  namespace: 'toolAnalogClock',
  mode: 'client',
  categoryKey: 'life',
  icon: Watch,
  meta: {
    zh: { title: '机械时钟', description: '机械表盘与主题时钟' },
    en: { title: 'Analog Clock', description: 'Mechanical clock with themes' },
  },
  loadComponent: () => import('./src/AnalogClock'),
  loadMessages: {
    zh: () => import('./src/locales/zh.json'),
    en: () => import('./src/locales/en.json'),
  },
})
