import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { updateHolidaySource, validateHolidayData, syncHolidayFile } from './sync-holidays.mjs'

const source = `import type { HolidayPlan } from './types'
const RAW: Record<string, [string, 0 | 1]> = {
  // 2024：https://www.gov.cn/example
  '2024-01-01': ['元旦', 1],
  // 2025：https://www.gov.cn/example
  '2025-01-26': ['春节', 0],
}
export const HOLIDAY_YEAR_MIN = 2024
export const HOLIDAY_YEAR_MAX = 2025
`

function fixture(year) {
  const names = ['元旦', '春节', '清明节', '劳动节', '端午节', '中秋节', '国庆节']
  return {
    year,
    papers: ['https://www.gov.cn/example'],
    days: names.map((name, i) => ({
      name, date: `${year}-${String(i + 1).padStart(2, '0')}-01`, isOffDay: true,
    })),
  }
}

test('merges requested years, preserves history, sorts and is idempotent', () => {
  const data = fixture(2026)
  data.days.reverse()
  const result = updateHolidaySource(source, [{ year: 2026, data }])
  assert.ok(result.includes("  // 2024：https://www.gov.cn/example\n  '2024-01-01': ['元旦', 1],"))
  assert.ok(result.includes("  // 2025：https://www.gov.cn/example\n  '2025-01-26': ['春节', 0],"))
  assert.match(result, /HOLIDAY_YEAR_MIN = 2024/)
  assert.match(result, /HOLIDAY_YEAR_MAX = 2026/)
  assert.ok(result.indexOf("'2026-01-01'") < result.indexOf("'2026-07-01'"))
  assert.equal(updateHolidaySource(result, [{ year: 2026, data }]), result)
})

test('replaces only the requested year and rejects gaps and unknown source layouts', () => {
  const result = updateHolidaySource(source, [{ year: 2025, data: fixture(2025) }])
  assert.ok(!result.includes("'2025-01-26'"))
  assert.ok(result.includes("'2024-01-01'"))
  assert.throws(() => updateHolidaySource(source, [{ year: 2027, data: fixture(2027) }]), /缺口/)
  assert.throws(() => updateHolidaySource(source.replace('const RAW:', 'const OTHER:'), [{ year: 2026, data: fixture(2026) }]), /RAW/)
  assert.throws(() => updateHolidaySource(source, [
    { year: 2026, data: fixture(2026) }, { year: 2026, data: fixture(2026) },
  ]), /重复/)
})

test('rejects incomplete, duplicate, invalid and cross-year records', () => {
  for (const mutate of [
    d => { d.year = 2025 },
    d => { d.papers = [] },
    d => { d.days.pop() },
    d => { d.days.push(d.days[0]) },
    d => { d.days[0].date = '2026-02-30' },
    d => { d.days[0].date = '2025-12-31' },
    d => { d.days[0].isOffDay = 'true' },
    d => { d.days[0].name = "坏名'称" },
  ]) {
    const data = fixture(2026)
    mutate(data)
    assert.throws(() => validateHolidayData(2026, data))
  }
})

test('failed downloads or validation leave the file untouched', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holiday-sync-'))
  const path = join(dir, 'holidays.ts')
  try {
    await writeFile(path, source)
    await assert.rejects(syncHolidayFile(path, [2026, 2027], async year => {
      if (year === 2027) throw new Error('download failed')
      return fixture(year)
    }), /download failed/)
    assert.equal(await readFile(path, 'utf8'), source)
    await assert.rejects(syncHolidayFile(path, [2026], async () => ({ year: 2026, days: [] })))
    assert.equal(await readFile(path, 'utf8'), source)
    assert.equal(await syncHolidayFile(path, [2026], async year => fixture(year)), true)
    assert.equal(await syncHolidayFile(path, [2026], async year => fixture(year)), false)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('does not overwrite a file changed during download', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holiday-sync-'))
  const path = join(dir, 'holidays.ts')
  try {
    await writeFile(path, source)
    await assert.rejects(syncHolidayFile(path, [2026], async year => {
      await writeFile(path, source + '// changed externally\n')
      return fixture(year)
    }), /其他进程修改/)
    assert.equal(await readFile(path, 'utf8'), source + '// changed externally\n')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
