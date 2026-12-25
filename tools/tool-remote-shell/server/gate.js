import crypto from 'node:crypto';

export const GATE_BAD_TOKEN = 'bad_token';

// 配置访问口令后启用远程终端，缺少口令时拒绝连接。
export function readGateConfig(env = process.env) {
  const token = (env.REMOTE_SHELL_TOKEN || '').trim();
  return { token, requiresToken: true, enabled: token.length > 0 };
}

// 定长比较：用 !== 比 token 会因为提前返回而泄漏公共前缀长度
function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function checkGate(config, providedToken) {
  if (!config.enabled || !config.token) return { ok: false, code: 'disabled' };
  if (!providedToken || !safeEqual(config.token, providedToken)) {
    return { ok: false, code: GATE_BAD_TOKEN };
  }
  return { ok: true };
}
