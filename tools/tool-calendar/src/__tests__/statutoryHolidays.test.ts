import { describe, it, expect } from 'vitest'
import { getHolidayPlan, HOLIDAY_YEAR_MAX, HOLIDAY_YEAR_MIN } from '../lib/statutoryHolidays'
import { buildMonthGrid, buildRange, startOfWeek, toDateKey } from '../lib/days'

describe('getHolidayPlan', () => {
  it('marks a statutory day off', () => {
    expect(getHolidayPlan('2026-10-01')).toEqual({ name: '国庆节', isOffDay: true })
  })

  it('marks a make-up workday', () => {
    expect(getHolidayPlan('2026-10-10')).toEqual({ name: '国庆节', isOffDay: false })
  })

  it.each([
    ['2027-01-01', '2027-01-03', '元旦'],
    ['2027-02-05', '2027-02-13', '春节'],
    ['2027-04-03', '2027-04-05', '清明节'],
    ['2027-05-01', '2027-05-05', '劳动节'],
    ['2027-06-09', '2027-06-09', '端午节'],
    ['2027-09-15', '2027-09-15', '中秋节'],
    ['2027-10-01', '2027-10-07', '国庆节'],
  ])('marks every day in the 2027 %s–%s holiday', (start, end, name) => {
    const first = new Date(start + 'T00:00:00Z').getTime()
    const last = new Date(end + 'T00:00:00Z').getTime()
    for (let time = first; time <= last; time += 86400000) {
      const key = new Date(time).toISOString().slice(0, 10)
      expect(getHolidayPlan(key)).toEqual({ name, isOffDay: true })
    }
  })

  it.each([
    ['2027-01-31', '春节'],
    ['2027-02-14', '春节'],
    ['2027-05-08', '劳动节'],
    ['2027-09-26', '国庆节'],
    ['2027-10-09', '国庆节'],
  ])('marks %s as a make-up workday', (date, name) => {
    expect(getHolidayPlan(date)).toEqual({ name, isOffDay: false })
  })

  it('retains historical plans and leaves ordinary days unmarked', () => {
    expect(HOLIDAY_YEAR_MIN).toBe(2024)
    expect(HOLIDAY_YEAR_MAX).toBe(2027)
    expect(getHolidayPlan('2024-02-04')).toEqual({ name: '春节', isOffDay: false })
    expect(getHolidayPlan('2025-10-08')).toEqual({ name: '国庆节、中秋节', isOffDay: true })
    expect(getHolidayPlan('2026-02-23')).toEqual({ name: '春节', isOffDay: true })
    expect(getHolidayPlan('2027-02-04')).toBeNull()
    expect(getHolidayPlan('2027-10-08')).toBeNull()
  })

  it('returns null for an ordinary day and for years outside the snapshot', () => {
    expect(getHolidayPlan('2026-06-03')).toBeNull()
    expect(getHolidayPlan(`${HOLIDAY_YEAR_MAX + 1}-10-01`)).toBeNull()
    expect(getHolidayPlan(`${HOLIDAY_YEAR_MIN - 1}-10-01`)).toBeNull()
  })
})

describe('view ranges', () => {
  it('starts a week on Sunday', () => {
    // 2026-09-07 是星期一 → 该周从 09-06 开始
    expect(toDateKey(startOfWeek(new Date(2026, 8, 7)))).toBe('2026-09-06')
    expect(toDateKey(startOfWeek(new Date(2026, 8, 6)))).toBe('2026-09-06')
  })

  it('builds a 7-day week starting at the given date', () => {
    const cells = buildRange(startOfWeek(new Date(2026, 8, 7)), 7, '')
    expect(cells).toHaveLength(7)
    expect(cells.map((c) => c.day)).toEqual([6, 7, 8, 9, 10, 11, 12])
  })

  it('pads the month grid with adjacent months to whole weeks', () => {
    // 2026-02 从星期日开始、28 天 → 正好 4 周，不需要补齐
    const feb = buildMonthGrid(2026, 1, '')
    expect(feb).toHaveLength(28)
    expect(feb[0].key).toBe('2026-02-01')

    // 2026-09 从星期二开始、30 天 → 5 周，首格是 8 月 30 日
    const sep = buildMonthGrid(2026, 8, '')
    expect(sep).toHaveLength(35)
    expect(sep[0].key).toBe('2026-08-30')
    expect(sep[sep.length - 1].key).toBe('2026-10-03')
    expect(sep.length % 7).toBe(0)
  })

  it('flags today', () => {
    const cells = buildRange(new Date(2026, 8, 7), 2, '2026-09-07')
    expect(cells[0].isToday).toBe(true)
    expect(cells[1].isToday).toBe(false)
  })
})

describe('year boundaries', () => {
  it('resolves each cell using its own year in a cross-year range', () => {
    const cells = buildRange(new Date(2026, 11, 31), 5, '')
    expect(cells.map(c => c.key)).toEqual([
      '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04',
    ])
    expect(cells.map(c => c.holiday?.isOffDay ?? null)).toEqual([null, true, true, true, null])
  })

  it('does not invent plans beyond the snapshot', () => {
    const cells = buildRange(new Date(2027, 11, 31), 3, '')
    expect(cells.map(c => c.key)).toEqual(['2027-12-31', '2028-01-01', '2028-01-02'])
    expect(cells.map(c => c.holiday)).toEqual([null, null, null])
    const january = buildMonthGrid(2027, 0, '')
    expect(january[0].key).toBe('2026-12-27')
    expect(january.find(c => c.key === '2027-01-01')?.holiday?.isOffDay).toBe(true)
  })
})
