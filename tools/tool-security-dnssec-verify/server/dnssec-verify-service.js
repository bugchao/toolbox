import { normalizeDnsName, runDig } from '../../../packages/service-core/src/dns-command.js'

// AD 由递归解析器设置，表示解析器已验证该次回答。网络路径仍需可信。
export function classifyDnssecAnswer(result) {
  if (result.err) return 'indeterminate'
  const status = result.stdout.match(/status:\s*([A-Z]+)/)?.[1]
  const flags = result.stdout.match(/flags:\s*([^;]+);/)?.[1].trim().split(/\s+/) ?? []
  const hasAnswer = result.stdout.split('\n').some(line => !line.startsWith(';') && /\sIN\s(?:A|AAAA|CNAME)\s/.test(line))
  if (status === 'NOERROR' && flags.includes('ad') && hasAnswer) return 'secure'
  return 'indeterminate'
}

export async function verifyDnssec(input) {
  const domain = normalizeDnsName(input)
  const [answer, key, ds] = await Promise.all([
    runDig(['@8.8.8.8', domain, 'A', '+dnssec', '+noall', '+comments', '+answer', '+time=3', '+tries=1']),
    runDig(['@8.8.8.8', domain, 'DNSKEY', '+short', '+time=3', '+tries=1']),
    runDig(['@8.8.8.8', domain, 'DS', '+short', '+time=3', '+tries=1']),
  ])
  const grade = classifyDnssecAnswer(answer)
  const records = result => result.err ? [] : result.stdout.trim().split('\n').filter(Boolean).slice(0, 3)
  const secure = grade === 'secure'
  return {
    domain, grade, valid: secure,
    summary: secure
      ? '公共递归解析器对本次 A 记录查询返回 AD 标志。结果依赖解析器及网络路径的可信性。'
      : '未获得可确认的验证结果，请检查解析器、网络和域名配置。',
    chain: [
      { level: 'Resolver', name: '8.8.8.8', status: secure ? 'valid' : 'warning',
        detail: secure ? '本次查询返回 AD 标志' : '本次查询未确认 DNSSEC 验证通过', records: [] },
      { level: 'Domain', name: domain, status: 'warning',
        detail: 'DNSKEY 和 DS 记录仅供查看，记录存在本身不能证明签名有效。',
        records: [...records(key).map(r => 'DNSKEY ' + r), ...records(ds).map(r => 'DS ' + r)] },
    ],
  }
}
