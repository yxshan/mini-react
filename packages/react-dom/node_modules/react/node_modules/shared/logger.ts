// logger.ts
export let LOG_ENABLED = true; // 可以手动改成 false 关闭日志

export function setLogEnabled(enabled: boolean) {
  LOG_ENABLED = enabled;
}

export function log(...args: any[]) {
  if (LOG_ENABLED) {
    console.log(...args);
  }
}

export function warn(...args: any[]) {
  if (LOG_ENABLED) {
    console.warn(...args);
  }
}

export function error(...args: any[]) {
  if (LOG_ENABLED) {
    console.error(...args);
  }
}

export function group(title?: string, depth: number = 0) {
  if (LOG_ENABLED) {
    if (title) {
      console.group(' '.repeat(depth * 2) + title);
    } else {
      console.group();
    }
  }
}

export function groupEnd() {
  if (LOG_ENABLED) {
    console.groupEnd();
  }
}

export function logWithDepth(depth: number, ...args: any[]) {
  if (LOG_ENABLED) {
    console.log(' '.repeat(depth * 2), ...args);
  }
}
