'use strict';

const { shallowEqual } = require('shared/shallowEqual');
const {
  setLogEnabled,
  log,
  warn,
  error,
  group,
  groupEnd,
  logWithDepth,
  setLogSink,
  getLogs,
  clearLogs,
} = require('shared/logger');

describe('SharedUtils', () => {
  it('implements shallow equality', () => {
    expect(shallowEqual({ a: 1 }, { a: 1 })).toBe(true);
    expect(shallowEqual(1, 1)).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(shallowEqual({ a: 1 }, { b: 1 })).toBe(false);
    expect(shallowEqual(null, {})).toBe(false);
  });

  it('toggles logger output', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const groupSpy = jest.spyOn(console, 'group').mockImplementation(() => {});
    const groupEndSpy = jest.spyOn(console, 'groupEnd').mockImplementation(() => {});

    setLogEnabled(true);
    log('log');
    warn('warn');
    error('error');
    group('group', 1);
    groupEnd();
    logWithDepth(1, 'depth');

    setLogEnabled(false);
    log('off');
    warn('off');
    error('off');
    group('off');
    groupEnd();
    logWithDepth(1, 'off');

    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(groupSpy).toHaveBeenCalledTimes(1);
    expect(groupEndSpy).toHaveBeenCalledTimes(1);

    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    groupSpy.mockRestore();
    groupEndSpy.mockRestore();
  });

  it('collects log entries through sinks', () => {
    const entries = [];
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const unsubscribe = setLogSink((entry) => entries.push(entry));

    clearLogs();
    setLogEnabled(false);
    log('a');
    error('boom');
    group('g', 1);
    groupEnd();

    expect(entries.map((entry) => entry.level)).toEqual(['log', 'error', 'group', 'groupEnd']);
    expect(getLogs().some((entry) => entry.args.includes('boom'))).toBe(true);

    unsubscribe();
    clearLogs();
    errorSpy.mockRestore();
  });
});
