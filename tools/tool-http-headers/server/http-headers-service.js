import { resolvePublicUrl } from '../../../packages/service-core/src/public-url.js'
import https from 'https';
import http from 'http';
import { URL } from 'url';

const SECURITY_HEADER_KEYS = [
  'strict-transport-security',
  'content-security-policy',
  'x-frame-options',
  'x-content-type-options',
  'x-xss-protection',
  'referrer-policy',
  'permissions-policy',
];

/**
 * 计算安全评分
 */
function calcSecurityScore(headers) {
  const present = SECURITY_HEADER_KEYS.filter(k =>
    Object.keys(headers).some(h => h.toLowerCase() === k)
  );
  return Math.round((present.length / SECURITY_HEADER_KEYS.length) * 100);
}

/**
 * 发起 HTTP 请求并获取响应头
 */
async function fetchHeaders(targetUrl, maxRedirects = 5) {
  const redirectChain = []
  let current = targetUrl
  for (let count = 0; count <= maxRedirects; count++) {
    const { url, hostname, address, family } = await resolvePublicUrl(current)
    const lib = url.protocol === 'https:' ? https : http
    const start = Date.now()
    const response = await new Promise((resolve, reject) => {
      const req = lib.request({
        hostname, port: url.port || undefined, path: url.pathname + url.search,
        method: 'HEAD', timeout: 8000, family,
        // 连接时使用已校验的地址，避免 DNS 再解析。
        lookup: (_host, options, callback) => options.all
          ? callback(null, [{ address, family }])
          : callback(null, address, family),
        headers: { 'User-Agent': 'Toolbox-HeaderChecker/1.0' },
      }, res => {
        res.resume()
        resolve({ statusCode: res.statusCode, headers: res.headers })
      })
      req.on('timeout', () => req.destroy(new Error('请求超时')))
      req.on('error', reject)
      req.end()
    })
    redirectChain.push(url.href)
    if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
      if (count === maxRedirects) throw new Error('重定向次数过多')
      current = new URL(response.headers.location, url).href
      continue
    }
    return {
      url: url.href, ...response, statusText: getStatusText(response.statusCode),
      responseTime: Date.now() - start,
      redirectChain: redirectChain.length > 1 ? redirectChain : undefined,
      securityScore: calcSecurityScore(response.headers), timestamp: new Date().toISOString(),
    }
  }
  throw new Error('重定向次数过多')
}

function getStatusText(code) {
  const map = {
    200: 'OK', 201: 'Created', 204: 'No Content',
    301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
    400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
    404: 'Not Found', 405: 'Method Not Allowed',
    500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
  };
  return map[code] || 'Unknown';
}

export async function getHttpHeaders(url) {
  if (!url || typeof url !== 'string') throw new Error('URL is required');

  const raw = await fetchHeaders(url);

  // 整理 headers 为数组格式
  const headers = Object.entries(raw.headers).map(([name, value]) => ({
    name,
    value: Array.isArray(value) ? value.join(', ') : value,
  }));

  return {
    ...raw,
    headers,
  };
}
