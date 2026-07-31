import internals from 'shared/internals';
import { FiberNode } from '../fiber/fiber';
import { Dispatch, Dispatcher } from 'react/src/currentDispatcher';
import {
  basicStateReducer,
  createUpdate,
  createUpdateQueue,
  enqueueUpdate,
  processUpdateQueue,
  Update,
  UpdateQueue,
} from './updateQueue';
import { Action, ReactContext, Thenable, Usable } from 'shared/ReactTypes';
import { scheduleUpdateOnFiber } from '../reconciler/scheduleWork';
import { markWipReceivedUpdate } from '../reconciler/renderState';
import {
  Lane,
  mergeLanes,
  NoLane,
  NoLanes,
  removeLanes,
  requestUpdateLanes,
} from '../fiber/fiberLanes';
import { log, warn } from 'shared/logger';
import { Flags, PassiveEffect } from '../fiber/fiberFlags';
import { HookHasEffect, Passive } from './hookEffectTags';
import currentBatchConfig from 'react/src/currentBatchConfig';
import { REACT_CONTEXT_TYPE } from 'shared/ReactSymbols';
import { trackUsedThenable } from '../suspense/thenable';
import { readContext as readContextOrigin } from '../fiberContext';

interface Hook {
  memoizedState: any;
  updateQueue: unknown;
  next: Hook | null;
  baseState: any;
  baseQueue: Update<any> | null;
}

type EffectCallback = () => void;
export type HookDeps = any[] | null;

export interface Effect {
  tag: Flags;
  create: EffectCallback | void;
  destroy: EffectCallback | void;
  deps: HookDeps;
  next: Effect | null;
}

export interface FCUpdateQueue<State> extends UpdateQueue<State> {
  lastEffect: Effect | null;
  lastRenderedState: State;
}

let currentlyRenderingFiber: FiberNode | null = null;
let workInProgressHook: Hook | null = null;
let currentHook: Hook | null = null;
let renderLane: Lane = NoLane;

const { currentDispatcher } = internals;

export function renderWithHooks(
  workInProgress: FiberNode,
  Component: FiberNode['type'],
  lane: Lane,
) {
  // 赋值操作
  currentlyRenderingFiber = workInProgress;
  // 重置hooks链表
  workInProgress.memoizedState = null;
  // 重置effect链表
  workInProgress.updateQueue = null;

  renderLane = lane;

  const current = workInProgress.alternate;

  if (current !== null) {
    // update
    currentDispatcher.current = HooksDispatcherOnUpdate;
  } else {
    // mount
    currentDispatcher.current = HooksDispatcherOnMount;
  }

  // if (typeof Component !== 'function' && Component.type !== null) {
  //   Component = Component.type;
  // }

  const props = workInProgress.pendingProps;
  const children = Component(props);

  // 重置操作
  currentlyRenderingFiber = null;
  workInProgressHook = null;
  currentHook = null;
  renderLane = NoLane;

  return children;
}

const HooksDispatcherOnMount: Dispatcher = {
  useState: mountState,
  useEffect: mountEffect,
  useTransition: mountTransition,
  useRef: mountRef,
  useContext: readContext,
  use,
  useCallback: mountCallback,
  useMemo: mountMemo,
};

const HooksDispatcherOnUpdate: Dispatcher = {
  useState: updateState,
  useEffect: updateEffect,
  useTransition: updateTransition,
  useRef: updateRef,
  useContext: readContext,
  use,
  useCallback: updateCallback,
  useMemo: updateMemo,
};

function mountState<State>(initialState: (() => State) | State): [State, Dispatch<State>] {
  // 找到当前useState对应的hook数据
  const hook = mountWorkInProgressHook();

  let memoizedState;
  if (initialState instanceof Function) {
    memoizedState = initialState();
  } else {
    memoizedState = initialState;
  }

  const queue = createFCUpdateQueue<State>();
  hook.updateQueue = queue;
  hook.memoizedState = memoizedState;
  hook.baseState = memoizedState;

  log(
    '[mountState] 挂载 state, 新值:',
    memoizedState,
    'baseQueue:',
    queue,
    'baseState:',
    memoizedState,
  );

  // @ts-expect-error 忽略currentlyRenderingFiber = null的情况
  const dispatch = dispatchSetState.bind(null, currentlyRenderingFiber, queue);
  queue.dispatch = dispatch;

  queue.lastRenderedState = memoizedState;

  return [memoizedState, dispatch];
}

function dispatchSetState<State>(
  fiber: FiberNode,
  updateQueue: FCUpdateQueue<State>,
  action: Action<State>,
) {
  const lane = requestUpdateLanes();
  const update = createUpdate(action, lane);

  // eager策略
  const current = fiber.alternate;
  if (fiber.lanes === NoLanes && (current === null || current.lanes === NoLanes)) {
    const currentState = updateQueue.lastRenderedState;
    const eagerState = basicStateReducer(currentState, action);
    update.hasEagerState = true;
    update.eagerState = eagerState;

    if (Object.is(currentState, eagerState)) {
      enqueueUpdate(updateQueue, update, fiber, NoLane);

      log('[dispatchSetState] 命中eagerState的fiber：', fiber, 'eagerState:', eagerState);

      return;
    }
  }

  enqueueUpdate(updateQueue, update, fiber, lane);
  scheduleUpdateOnFiber(fiber, lane);
}

function mountEffect(create: EffectCallback | void, deps: HookDeps) {
  const hook = mountWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  (currentlyRenderingFiber as FiberNode).flags |= PassiveEffect;

  hook.memoizedState = pushEffect(Passive | HookHasEffect, create, undefined, nextDeps);
}

function pushEffect(
  hookFlags: Flags,
  create: EffectCallback | void,
  destroy: EffectCallback | void,
  deps: HookDeps,
): Effect {
  const effect: Effect = {
    tag: hookFlags,
    create,
    destroy,
    deps,
    next: null,
  };

  const fiber = currentlyRenderingFiber as FiberNode;
  const updateQueue = fiber.updateQueue as FCUpdateQueue<any>;

  if (updateQueue === null) {
    const updateQueue = createFCUpdateQueue();
    fiber.updateQueue = updateQueue;
    effect.next = effect;
    updateQueue.lastEffect = effect;
  } else {
    const lastEffect = updateQueue.lastEffect;

    if (lastEffect === null) {
      effect.next = effect;
      updateQueue.lastEffect = effect;
    } else {
      const firstEffect = lastEffect.next;
      lastEffect.next = effect;
      effect.next = firstEffect;
      updateQueue.lastEffect = effect;
    }
  }

  return effect;
}

function createFCUpdateQueue<State>() {
  const updateQueue = createUpdateQueue<State>() as FCUpdateQueue<State>;
  updateQueue.lastEffect = null;

  return updateQueue;
}

function mountTransition(): [boolean, (callback: () => void) => void] {
  const [isPending, setIsPending] = mountState(false);
  const hook = mountWorkInProgressHook();
  const start = startTransition.bind(null, setIsPending);

  hook.memoizedState = start;
  return [isPending, start];
}

function startTransition(setIsPending: Dispatch<boolean>, callback: () => void) {
  setIsPending(true);
  const prevTransition = currentBatchConfig.transition;
  currentBatchConfig.transition = 1;

  callback();
  setIsPending(false);

  currentBatchConfig.transition = prevTransition;
}

function mountRef<T>(initialValue: T): { current: T } {
  const hook = mountWorkInProgressHook();
  const ref = { current: initialValue };

  hook.memoizedState = ref;

  return ref;
}

function mountCallback<T>(callback: T, deps: HookDeps | undefined) {
  const hook = mountWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  hook.memoizedState = [callback, nextDeps];
  return callback;
}

function mountMemo<T>(nextCreate: () => T, deps: HookDeps | undefined) {
  const hook = mountWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const nextValue = nextCreate();
  hook.memoizedState = [nextValue, nextDeps];
  return nextValue;
}

function mountWorkInProgressHook(): Hook {
  const hook: Hook = {
    memoizedState: null,
    updateQueue: null,
    next: null,
    baseQueue: null,
    baseState: null,
  };

  if (workInProgressHook === null) {
    // mount时的第一个hook
    if (currentlyRenderingFiber === null) {
      throw new Error('请在函数组件内调用Hook');
    } else {
      workInProgressHook = hook;
      currentlyRenderingFiber.memoizedState = workInProgressHook;
    }
  } else {
    // mount时后续的hook
    workInProgressHook.next = hook;
    workInProgressHook = hook;
  }

  return workInProgressHook;
}

function updateState<State>(): [State, Dispatch<State>] {
  const hook = updateWorkInProgressHook();
  const queue = hook.updateQueue as FCUpdateQueue<State>;
  const baseState = hook.baseState;
  const pending = queue.shared.pending;
  const current = currentHook as Hook;

  let baseQueue = current.baseQueue;

  if (pending) {
    const updates: any[] = [];
    const first = pending.next;
    let cur = first;
    do {
      if (cur !== null) {
        updates.push(cur.action);
        cur = cur.next;
      } else {
        warn('[updateState] pending is null');
      }
    } while (cur !== first);

    log('[updateState] 收到更新队列:', updates);
  } else {
    log('[updateState] 本次没有 pending updates');
  }

  if (pending !== null) {
    // pending baseQueue update保存在current中
    if (baseQueue !== null) {
      const baseFirst = baseQueue?.next;
      const pendingFirst = pending.next;

      baseQueue.next = pendingFirst;
      pending.next = baseFirst;
    }

    baseQueue = pending;
    current.baseQueue = pending;
    queue.shared.pending = null;
  }

  if (baseQueue !== null) {
    const prevState = hook.memoizedState;
    const {
      memorizedState,
      baseQueue: newBaseQueue,
      baseState: newBaseState,
    } = processUpdateQueue(baseState, baseQueue, renderLane, (update) => {
      const skippedLane = update.lane;
      const fiber = currentlyRenderingFiber as FiberNode;
      fiber.lanes = mergeLanes(fiber.lanes, skippedLane);
    });

    log(
      '[updateState] 更新 state, 新值:',
      memorizedState,
      'NewBaseQueue:',
      newBaseQueue,
      'neweBaseState:',
      newBaseState,
    );

    if (!Object.is(prevState, memorizedState)) {
      markWipReceivedUpdate();
    }

    hook.memoizedState = memorizedState;
    hook.baseQueue = newBaseQueue;
    hook.baseState = newBaseState;

    queue.lastRenderedState = memorizedState;
  }

  return [hook.memoizedState, queue.dispatch as Dispatch<State>];
}

function updateEffect(create: EffectCallback | void, deps: HookDeps) {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  let destroy: EffectCallback | void;

  log('[updateEffect] deps=', nextDeps);

  if (currentHook !== null) {
    const prevEffect = currentHook.memoizedState as Effect;
    destroy = prevEffect.destroy;

    if (nextDeps !== null) {
      const prevDeps = prevEffect.deps;
      if (areHookInputsEqual(nextDeps, prevDeps)) {
        log('[updateEffect] 依赖未变化，复用上次 effect');

        hook.memoizedState = pushEffect(Passive, create, destroy, nextDeps);
        return;
      }
    }

    (currentlyRenderingFiber as FiberNode).flags |= PassiveEffect;

    log('[updateEffect] 依赖变化，推入新的 effect');

    hook.memoizedState = pushEffect(Passive | HookHasEffect, create, destroy, nextDeps);
  }
}

function areHookInputsEqual(nextDeps: HookDeps, prevDeps: HookDeps) {
  if (prevDeps === null || nextDeps === null || prevDeps.length !== nextDeps.length) {
    return false;
  }
  for (let i = 0; i < nextDeps.length; i++) {
    if (Object.is(prevDeps[i], nextDeps[i])) {
      continue;
    }
    return false;
  }
  return true;
}

function updateTransition(): [boolean, (callback: () => void) => void] {
  const [isPending] = updateState();
  const hook = updateWorkInProgressHook();
  const start = hook.memoizedState;

  return [isPending as boolean, start];
}

function updateRef<T>(): { current: T } {
  const hook = updateWorkInProgressHook();

  return hook.memoizedState;
}

function updateWorkInProgressHook(): Hook {
  let nextCurrentHook: Hook | null = null;

  if (currentHook === null) {
    // FC update时的第一个hook
    const current = currentlyRenderingFiber?.alternate;
    if (current !== null) {
      nextCurrentHook = current?.memoizedState;
    } else {
      // mount
      nextCurrentHook = null;
    }
  } else {
    // FC update时的后续的hook
    nextCurrentHook = currentHook.next;
  }

  if (nextCurrentHook === null) {
    throw new Error(`组件${currentlyRenderingFiber?.type}本次执行时的hook比上次执行的多`);
  }

  currentHook = nextCurrentHook as Hook;
  const newHook: Hook = {
    memoizedState: currentHook.memoizedState,
    updateQueue: currentHook.updateQueue,
    next: null,
    baseQueue: currentHook.baseQueue,
    baseState: currentHook.baseState,
  };

  if (workInProgressHook === null) {
    // mount时的第一个hook
    if (currentlyRenderingFiber === null) {
      throw new Error('请在函数组件内调用Hook');
    } else {
      workInProgressHook = newHook;
      currentlyRenderingFiber.memoizedState = workInProgressHook;
    }
  } else {
    // mount时后续的hook
    workInProgressHook.next = newHook;
    workInProgressHook = newHook;
  }

  return workInProgressHook;
}

function updateCallback<T>(callback: T, deps: HookDeps | undefined) {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const prevState = hook.memoizedState;

  if (nextDeps !== null) {
    const prevDeps = prevState[1];
    if (areHookInputsEqual(nextDeps, prevDeps)) {
      return prevState[0];
    }
  }
  hook.memoizedState = [callback, nextDeps];
  return callback;
}

function updateMemo<T>(nextCreate: () => T, deps: HookDeps | undefined) {
  const hook = updateWorkInProgressHook();
  const nextDeps = deps === undefined ? null : deps;
  const prevState = hook.memoizedState;

  if (nextDeps !== null) {
    const prevDeps = prevState[1];
    if (areHookInputsEqual(nextDeps, prevDeps)) {
      return prevState[0];
    }
  }
  const nextValue = nextCreate();
  hook.memoizedState = [nextValue, nextDeps];
  return nextValue;
}

function readContext<Value>(context: ReactContext<Value>): Value {
  const consumer = currentlyRenderingFiber as FiberNode;
  return readContextOrigin(consumer, context);
}

function use<T>(usable: Usable<T>): T {
  if (usable !== null && typeof usable === 'object') {
    if (typeof (usable as Thenable<T>).then === 'function') {
      // thenable
      const thenable = usable as Thenable<T>;
      return trackUsedThenable(thenable);
    } else if ((usable as ReactContext<T>).$$typeof === REACT_CONTEXT_TYPE) {
      const context = usable as ReactContext<T>;

      return readContext(context);
    }
  }
  throw new Error('不支持的use参数：' + usable);
}

export function resetHookOnUnwind() {
  currentlyRenderingFiber = null;
  currentHook = null;
  workInProgressHook = null;
}

export function bailoutHook(workInProgress: FiberNode, renderLane: Lane) {
  const current = workInProgress.alternate as FiberNode;
  workInProgress.updateQueue = current.updateQueue;
  workInProgress.flags &= ~PassiveEffect;

  current.lanes = removeLanes(current.lanes, renderLane);
}
