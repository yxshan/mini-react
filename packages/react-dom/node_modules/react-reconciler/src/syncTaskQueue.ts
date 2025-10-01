import { error, group, groupEnd, log } from 'shared/logger';

let syncQueue: ((...args: any) => void)[] | null = null;
let isFlushingSyncQueue: boolean = false;

export function scheduleSyncCallback(callback: (...args: any) => void) {
  log('[scheduleSyncCallback] 入队 callback:', callback.name || '匿名函数');

  if (syncQueue === null) {
    syncQueue = [callback];
  } else {
    syncQueue.push(callback);
  }

  log('[scheduleSyncCallback] 当前队列长度:', syncQueue.length);
}

export function flushSyncCallbacks() {
  if (!isFlushingSyncQueue && syncQueue !== null) {
    isFlushingSyncQueue = true;
    const queue = syncQueue;
    syncQueue = null;

    group('[flushSyncCallbacks] 执行队列');
    log('队列长度:', queue.length);

    try {
      queue.forEach((callback, i) => {
        log(`执行第 ${i + 1} 个 callback:`, callback.name || '匿名函数');

        callback();
      });
    } catch (e) {
      error('[flushSyncCallbacks] 执行报错:', e);
    } finally {
      isFlushingSyncQueue = false;
      syncQueue = null;

      groupEnd();
    }
  } else {
    log('[flushSyncCallbacks] 队列为空 或 正在执行中，跳过');
  }
}
