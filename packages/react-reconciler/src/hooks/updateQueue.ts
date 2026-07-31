import { Dispatch } from 'react/src/currentDispatcher';
import { Action } from 'shared/ReactTypes';
import { isSubsetOfLanes, Lane, mergeLanes, NoLane } from '../fiber/fiberLanes';
import { group, groupEnd, log } from 'shared/logger';
import { FiberNode } from '../fiber/fiber';

export interface Update<State> {
  action: Action<State>;
  lane: Lane;
  next: Update<any> | null;
  hasEagerState: boolean;
  eagerState: State | null;
}

export interface UpdateQueue<State> {
  shared: {
    pending: Update<State> | null; // 当前等待执行的更新
  };
  dispatch: Dispatch<State> | null;
}

export const createUpdate = <State>(
  action: Action<State>,
  lane: Lane,
  hasEagerState = false,
  eagerState = null,
): Update<State> => {
  log('[createUpdate]', { action, lane });

  return {
    action,
    lane,
    next: null,
    hasEagerState,
    eagerState,
  };
};

export const createUpdateQueue = <State>(): UpdateQueue<State> => {
  log('[createUpdateQueue] 初始化队列');

  return {
    shared: {
      pending: null,
    },
    dispatch: null,
  };
};

export const enqueueUpdate = <State>(
  updateQueue: UpdateQueue<State>,
  update: Update<State>,
  fiber: FiberNode,
  lane: Lane,
) => {
  const pending = updateQueue.shared.pending;

  log('[enqueueUpdate] 入队 update:', update, '当前 pending:', pending);

  if (pending === null) {
    update.next = update;
  } else {
    update.next = pending.next;
    pending.next = update;
  }
  updateQueue.shared.pending = update;

  fiber.lanes = mergeLanes(fiber.lanes, lane);
  const alternate = fiber.alternate;

  if (alternate !== null) {
    alternate.lanes = mergeLanes(alternate.lanes, lane);
  }

  log('[enqueueUpdate] 入队完成，队列尾部:', updateQueue.shared.pending);
};

export const processUpdateQueue = <State>(
  baseState: State,
  pendingUpdate: Update<State> | null,
  renderLane: Lane,
  onSkipUpdate?: <State>(update: Update<State>) => void,
): { memorizedState: State; baseState: State; baseQueue: Update<State> | null } => {
  // 默认情况下，结果就是初始 state（如果没有更新）
  const result: {
    memorizedState: State;
    baseState: State;
    baseQueue: Update<State> | null;
  } = { memorizedState: baseState, baseState, baseQueue: null };

  if (pendingUpdate !== null) {
    group('[processUpdateQueue] start');
    log('初始 baseState:', baseState, 'renderLane:', renderLane);

    const first = pendingUpdate.next;
    let pending = pendingUpdate.next as Update<any>;

    let newBaseState = baseState;
    let newBaseQueueFirst: Update<State> | null = null;
    let newBaseQueueLast: Update<State> | null = null;
    let newState = baseState;

    do {
      const updateLane = pending.lane;
      if (!isSubsetOfLanes(renderLane, updateLane)) {
        // 优先级不够，被跳过
        const clone = createUpdate(pending.action, pending.lane);

        onSkipUpdate?.(clone);

        // 是不是第一个被跳过的
        if (newBaseQueueFirst === null) {
          newBaseQueueFirst = clone;
          newBaseQueueLast = clone;
          newBaseState = newState;
        } else {
          (newBaseQueueLast as Update<State>).next = clone;
          newBaseQueueLast = clone;
        }
      } else {
        // 优先级足够
        if (newBaseQueueLast !== null) {
          const clone = createUpdate(pending.action, NoLane);
          newBaseQueueLast.next = clone;
          newBaseQueueLast = clone;
        }

        const action = pending.action;

        log('处理 action:', action, '当前 newState:', newState);

        if (pending.hasEagerState) {
          newState = pending.eagerState;
        } else {
          newState = basicStateReducer(newState, action);
        }

        log('更新后 newState:', newState);
      }
      pending = pending.next as Update<any>;
    } while (pending !== first);

    log('最终 memorizedState:', newState);
    groupEnd();

    if (newBaseQueueLast === null) {
      // 本次计算没有update被跳过
      newBaseState = newState;
    } else {
      newBaseQueueLast.next = newBaseQueueFirst;
    }
    result.memorizedState = newState;
    result.baseState = newBaseState;
    result.baseQueue = newBaseQueueLast;
  }

  return result;
};

export function basicStateReducer<State>(state: State, action: Action<State>): State {
  if (action instanceof Function) {
    return action(state);
  } else {
    return action;
  }
}
