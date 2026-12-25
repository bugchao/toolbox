#!/usr/bin/env node
// 同步指定年份，保留未指定年份的数据。用法：node scripts/sync-holidays.mjs 2027
import { readFile, writeFile, rename, unlink, stat } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'

const output = fileURLToPath(new URL('../tools/tool-calendar/src/lib/statutoryHolidays.ts', import.meta.url))
const holidayNames = ['元旦', '春节', '清明节', '劳动节', '端午节', '中秋节', '国庆节']

export function validateHolidayData(year, data) {
  if (data?.year !== year || !Array.isArray(data.days) || !data.days.length) {
    throw new Error(`${year} 年数据缺失或年份不匹配`)
  }
  const paper = data.papers?.[0]
  if (typeof paper !== 'string' || !/^https:\/\/www\.gov\.cn\/[^\s]+$/.test(paper)) {
    throw new Error(`${year} 年缺少有效的国务院通知链接`)
  }
  const dates = new Set()
  const offNames = new Set()
  for (const day of data.days) {
    if (!day || typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)
      || !day.date.startsWith(`${year}-`) || typeof day.isOffDay !== 'boolean'
      || typeof day.name !== 'string' || !/^[\p{Script=Han}、，·]+$/u.test(day.name)) {
      throw new Error(`${year} 年存在无效日期或节假日记录`)
    }
    const date = new Date(`${day.date}T00:00:00Z`)
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day.date || dates.has(day.date)) {
      throw new Error(`${year} 年日期无效或重复：${day.date}`)
    }
    dates.add(day.date)
    if (day.isOffDay) for (const name of holidayNames) if (day.name.includes(name)) offNames.add(name)
  }
  if (offNames.size !== holidayNames.length) throw new Error(`${year} 年节假日数据不完整`)
  return { paper, days: [...data.days].sort((a, b) => a.date.localeCompare(b.date)) }
}

export function updateHolidaySource(source, updates) {
  const rawPattern = /(^const RAW: Record<string, \[string, 0 \| 1\]> = \{\n)([\s\S]*?)(^\})/m
  const match = source.match(rawPattern)
  if (!match) throw new Error('无法识别 RAW 数据区，停止写入')
  const blocks = new Map()
  let currentYear
  for (const line of match[2].split('\n').filter(Boolean)) {
    const header = line.match(/^  \/\/ (\d{4})：https:\/\/[^\s]+$/)
    if (header) {
      currentYear = Number(header[1])
      if (blocks.has(currentYear)) throw new Error('历史年份重复，停止写入')
      blocks.set(currentYear, [line])
      continue
    }
    const entry = line.match(/^  '(\d{4})-\d{2}-\d{2}': \['[^'\\]+', [01]\],$/)
    if (!entry || Number(entry[1]) !== currentYear) throw new Error('无法识别历史数据，停止写入')
    blocks.get(currentYear).push(line)
  }
  if (!blocks.size || !updates.length) throw new Error('缺少历史数据或更新数据')
  const updatedYears = new Set()
  for (const { year, data } of updates) {
    if (!Number.isInteger(year) || year < 1000 || year > 9999 || updatedYears.has(year)) {
      throw new Error('更新年份无效或重复')
    }
    updatedYears.add(year)
    const { paper, days } = validateHolidayData(year, data)
    blocks.set(year, [
      `  // ${year}：${paper}`,
      ...days.map(day => `  '${day.date}': ['${day.name}', ${day.isOffDay ? 1 : 0}],`),
    ])
  }
  const years = [...blocks.keys()].sort((a, b) => a - b)
  if (years.some((year, index) => index > 0 && year !== years[index - 1] + 1)) {
    throw new Error('年份范围存在缺口，请先补齐缺失年份')
  }
  let result = source.replace(rawPattern, (_, start, body, end) =>
    start + years.map(year => blocks.get(year).join('\n')).join('\n') + '\n' + end)
  for (const [key, value] of [['MIN', years[0]], ['MAX', years.at(-1)]]) {
    const pattern = new RegExp(`^export const HOLIDAY_YEAR_${key} = \\d{4}$`, 'gm')
    if ([...result.matchAll(pattern)].length !== 1) throw new Error('无法识别年份范围，停止写入')
    result = result.replace(pattern, `export const HOLIDAY_YEAR_${key} = ${value}`)
  }
  return result
}

export async function syncHolidayFile(path, years, loadYear) {
  if (!years.length || years.some(year => !Number.isInteger(year) || year < 1000 || year > 9999)
    || new Set(years).size !== years.length) throw new Error('请提供不重复的四位年份')
  const original = await readFile(path, 'utf8')
  const updates = []
  // 所有请求和校验完成后才允许写入，任何一年失败都保留原文件。
  for (const year of years) updates.push({ year, data: await loadYear(year) })
  const result = updateHolidaySource(original, updates)
  if (result === original) return false
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    const { mode } = await stat(path)
    await writeFile(temporary, result, { flag: 'wx', mode })
    if (await readFile(path, 'utf8') !== original) throw new Error('文件已被其他进程修改，停止写入')
    await rename(temporary, path)
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error })
  }
  return true
}

async function loadRemoteYear(year) {
  const response = await fetch(`https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`, {
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error(`${year} 年下载失败：HTTP ${response.status}`)
  return response.json()
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const args = process.argv.slice(2)
    if (!args.length || args.some(arg => !/^\d{4}$/.test(arg))) {
      throw new Error('用法：node scripts/sync-holidays.mjs <年份> [...更多年份]')
    }
    const years = args.map(Number)
    const changed = await syncHolidayFile(output, years, loadRemoteYear)
    console.log(changed ? `已合并 ${years.join(', ')} 年数据` : '数据无变化')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
