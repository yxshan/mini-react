// logger.ts
export type LogLevel = 'log' | 'warn' | 'error' | 'group' | 'groupEnd';

export interface LogEntry {
  level: LogLevel;
  timestamp: number;
  args: any[];
}

export let LOG_ENABLED = false;

export function setLogEnabled(enabled: boolean) {
  LOG_ENABLED = enabled;
}

const logSinks: Array<(entry: LogEntry) => void> = [];
const logHistory: LogEntry[] = [];
const MAX_LOG_HISTORY = 200;

function emit(level: LogLevel, args: any[]) {
  const entry: LogEntry = {
    level,
    timestamp: Date.now(),
    args,
  };

  logHistory.push(entry);
  if (logHistory.length > MAX_LOG_HISTORY) {
    logHistory.shift();
  }

  for (const sink of logSinks) {
    sink(entry);
  }

  if (level === 'error' || LOG_ENABLED) {
    switch (level) {
      case 'log':
        console.log(...args);
        break;
      case 'warn':
        console.warn(...args);
        break;
      case 'error':
        console.error(...args);
        break;
      case 'group':
        if (args[0]) {
          console.group(' '.repeat(((args[1] as number | undefined) ?? 0) * 2) + String(args[0]));
        } else {
          console.group();
        }
        break;
      case 'groupEnd':
        console.groupEnd();
        break;
    }
  }
}

export function log(...args: any[]) {
  emit('log', args);
}

export function warn(...args: any[]) {
  emit('warn', args);
}

export function error(...args: any[]) {
  emit('error', args);
}

export function group(title?: string, depth: number = 0) {
  emit('group', [title, depth]);
}

export function groupEnd() {
  emit('groupEnd', []);
}

export function logWithDepth(depth: number, ...args: any[]) {
  emit('log', [' '.repeat(depth * 2), ...args]);
}

export function setLogSink(sink: (entry: LogEntry) => void) {
  logSinks.push(sink);
  return () => {
    const index = logSinks.indexOf(sink);
    if (index !== -1) {
      logSinks.splice(index, 1);
    }
  };
}

export function getLogs(): LogEntry[] {
  return logHistory.slice();
}

export function clearLogs() {
  logHistory.length = 0;
}
