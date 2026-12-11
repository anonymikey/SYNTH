// One write at a time for a storage scope, so a check and its write cannot interleave.
const locks = new Map();

export async function withLock(key, task) {
  const previous = locks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const queued = previous.then(() => gate);
  locks.set(key, queued);
  await previous.catch(() => {});
  try { return await task(); }
  finally {
    release();
    if (locks.get(key) === queued) locks.delete(key);
  }
}
