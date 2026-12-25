import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { createAsyncCache } from './async-cache.js'
import { defineServiceModule } from '@toolbox/service-core'

function readNewsFallback(rootDir) {
  const candidates = [
    path.join(rootDir, 'apps/web/public/news.json'),
    path.join(rootDir, 'public/news.json'),
  ]

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue

    try {
      return JSON.parse(fs.readFileSync(candidate, 'utf-8'))
    } catch {
      return []
    }
  }

  return []
}

export const contentService = defineServiceModule({
  id: 'content-service',
  name: 'Content Service',
  version: '1.0.0',
  kind: 'domain',
  summary: 'Content aggregation and feed-style APIs.',
  capabilities: ['news-api'],
  routePrefixes: ['/api/news'],
  async register(app, context) {
    const { rootDir } = context

    const execute = promisify(execFile)
    const require = createRequire(import.meta.url)
    const getNews = createAsyncCache(async () => {
      const directory = await fs.promises.mkdtemp(path.join(tmpdir(), 'toolbox-news-'))
      try {
        const outputPath = path.join(directory, 'news.json')
        const crawlerPath = path.join(rootDir, 'crawler', 'news_crawler.ts')
        await execute(process.execPath, ['--import', require.resolve('tsx'), crawlerPath, '--output', outputPath],
          { cwd: rootDir, timeout: 120000, maxBuffer: 1024 * 1024 })
        return JSON.parse(await fs.promises.readFile(outputPath, 'utf8'))
      } finally {
        await fs.promises.rm(directory, { recursive: true, force: true })
      }
    }, 5 * 60 * 1000)

    app.get('/api/news', async (req, res) => {
      try {
        res.json(await getNews())
      } catch (error) {
        console.error('爬虫执行错误:', error.message)
        res.json(readNewsFallback(rootDir))
      }
    })
  },
})
