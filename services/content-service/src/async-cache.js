// 同一时间只执行一次加载，成功结果在有效期内复用。
export function createAsyncCache(load, ttlMs, now = Date.now) {
  let value
  let expires = 0
  let pending
  return async function get() {
    if (expires > now()) return value
    if (!pending) {
      pending = Promise.resolve().then(load).then(result => {
        value = result
        expires = now() + ttlMs
        return result
      }).finally(() => { pending = undefined })
    }
    return pending
  }
}
