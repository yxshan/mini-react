import { scheduleMicroTask } from 'hostConfig';
import { FiberNode, FiberRootNode } from '../fiber/fiber';
import {
  getHighestPriorityLane,
  Lane,
  lanesToSchedulerPriority,
  markRootPinged,
  mergeLanes,
  NoLane,
  SyncLane,
} from '../fiber/fiberLanes';
import { HostRoot } from '../fiber/workTags';
import { flushSyncCallbacks, scheduleSyncCallback } from '../syncTaskQueue';
import { unstable_cancelCallback, unstable_scheduleCallback as schedulerCallback } from 'scheduler';
import { log } from 'shared/logger';
import { createUpdate, enqueueUpdate, UpdateQueue } from '../hooks/updateQueue';

type PerformWork = (root: FiberRootNode) => unknown;

let performWorkImpl: PerformWork | null = null;

export function setPerformWork(performWork: PerformWork) {
  performWorkImpl = performWork;
}

function markUpdateLaneFromFiberToRoot(fiber: FiberNode, lane: Lane): FiberRootNode | null {
  let node = fiber;
  let parent = node.return;

  while (parent !== null) {
    parent.childLanes = mergeLanes(parent.childLanes, lane);
    const alternate = parent.alternate;

    if (alternate !== null) {
      alternate.childLanes = mergeLanes(alternate.childLanes, lane);
    }

    node = parent;
    parent = node.return;
  }

  if (node.tag === HostRoot) {
    return node.stateNode as FiberRootNode;
  }

  return null;
}

export function markRootUpdated(root: FiberRootNode, lane: Lane) {
  root.pendingLanes = mergeLanes(root.pendingLanes, lane);
}

export function scheduleUpdateOnFiber(fiber: FiberNode, lane: Lane) {
  const root = markUpdateLaneFromFiberToRoot(fiber, lane);
  if (root === null) {
    return;
  }
  markRootUpdated(root, lane);
  ensureRootIsScheduled(root);
}

export function ensureRootIsScheduled(root: FiberRootNode) {
  const updateLane = getHighestPriorityLane(root.pendingLanes);
  const existingCallback = root.callbackNode;

  if (updateLane === NoLane) {
    if (existingCallback !== null) {
      unstable_cancelCallback(existingCallback);
    }
    root.callbackNode = null;
    root.callbackPriority = NoLane;

    return;
  }

  const curPriority = updateLane;
  const prevPriority = root.callbackPriority;

  if (curPriority === prevPriority) {
    return;
  }

  if (existingCallback !== null) {
    unstable_cancelCallback(existingCallback);
  }

  let newCallbackNode = null;

  if (updateLane === SyncLane) {
    log('[ensureRootIsScheduled] 在微任务中调度，优先级：', updateLane);

    scheduleSyncCallback(() => {
      performWorkImpl?.(root);
    });
    scheduleMicroTask(flushSyncCallbacks);
  } else {
    log('[ensureRootIsScheduled] 宏任务调度，优先级：', updateLane);

    const schedulerPriority = lanesToSchedulerPriority(updateLane);
    newCallbackNode = schedulerCallback(schedulerPriority, () => {
      return performWorkImpl?.(root) as any;
    });
  }

  root.callbackNode = newCallbackNode;
  root.callbackPriority = curPriority;
}

export function pingRoot(root: FiberRootNode, lane: Lane) {
  const hostRootFiber = root.current;
  const element = hostRootFiber.memoizedState;
  const update = createUpdate(element === null ? null : { ...element }, lane);
  enqueueUpdate(hostRootFiber.updateQueue as UpdateQueue<unknown>, update, hostRootFiber, lane);
  if (root.suspendedBoundaries.size > 0) {
    root.suspendedBoundaries.forEach((boundary) => {
      markSuspendedPathToRoot(boundary, lane);
    });
    root.suspendedBoundaries.clear();
  }
  markRootUpdated(root, lane);
  markRootPinged(root, lane);
  ensureRootIsScheduled(root);
}

function markSuspendedPathToRoot(fiber: FiberNode, lane: Lane) {
  let node: FiberNode | null = fiber;

  while (node !== null) {
    node.lanes = mergeLanes(node.lanes, lane);
    node.childLanes = mergeLanes(node.childLanes, lane);
    const alternate = node.alternate;
    if (alternate !== null) {
      alternate.lanes = mergeLanes(alternate.lanes, lane);
      alternate.childLanes = mergeLanes(alternate.childLanes, lane);
    }
    node = node.return;
  }
}
