import { execFile } from 'node:child_process'
import { domainToASCII } from 'node:url'

export function normalizeDnsName(value) {
  if (typeof value !== 'string' || value.length > 254) throw new Error('无效的域名')
  const input = value.trim().replace(/\.$/, '')
  if (!/^[\p{L}\p{M}\p{N}.-]+$/u.test(input)) throw new Error('无效的域名')
  const name = domainToASCII(input).toLowerCase()
  if (!name || name.length > 253 || !name.split('.').every(
    label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
  )) throw new Error('无效的域名')
  return name
}

// 参数始终独立传递，避免经过 Shell 解释。
export function runDig(args) {
  return new Promise(resolve => {
    execFile('dig', args, { timeout: 10000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ err, stdout: stdout || '', stderr: stderr || '' })
    })
  })
}
