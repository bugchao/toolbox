import { defineToolManifest } from '@toolbox/tool-registry'
import { Zap } from 'lucide-react'

export default defineToolManifest({
  id: 'tool-proxy-speed-test',
  path: '/proxy-speed-test',
  namespace: 'toolProxySpeedTest',
  mode: 'client',
  categoryKey: 'network',
  icon: Zap,
  meta: {
    zh: { title: '代理速度测试', description: '测试代理服务器的延迟和速度' },
    en: { title: 'Proxy Speed Test', description: 'Test proxy server latency and speed' },
  },
  loadComponent: () => import('./src/index'),
  loadMessages: {
    zh: () => import('./src/locales/zh.json'),
    en: () => import('./src/locales/en.json'),
  },
})
