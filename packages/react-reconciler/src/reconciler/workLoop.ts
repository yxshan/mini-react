import { beginWork } from './beginWork';
import { ensureRootIsScheduled, setPerformWork } from './scheduleWork';
import {
  commitHookEffectListCreate,
  commitHookEffectListDestroy,
  commitHookEffectListUnmount,
  commitLayoutEffects,
  commitMutationEffects,
} from '../commit/commitWork';
import { completeWork } from './completeWork';
import {
  createWorkInProgress,
  FiberNode,
  FiberRootNode,
  PendingPassiveEffects,
} from '../fiber/fiber';
import { HostEffectMask, MutationMask, NoFlags, PassiveMask } from '../fiber/fiberFlags';
import { flushSyncCallbacks } from '../syncTaskQueue';
import {
  getHighestPriorityLane,
  Lane,
  markRootFinished,
  NoLane,
  SyncLane,
} from '../fiber/fiberLanes';
import { error, group, groupEnd, log, warn } from 'shared/logger';
import {
  unstable_NormalPriority as NormalPriority,
  unstable_scheduleCallback as schedulerCallback,
  unstable_shouldYield,
} from 'scheduler';
import { HookHasEffect, Passive } from '../hooks/hookEffectTags';
import { getSuspenseThenable, SuspenseException } from '../suspense/thenable';
import { resetHookOnUnwind } from '../hooks/fiberHooks';
import { throwException } from '../suspense/fiberThrow';
import { unwindWork } from '../suspense/fiberUnwindWork';

type RootExitStatus = number;
type SuspendedReason =
  | typeof NotSuspended
  | typeof SuspendedOnError
  | typeof SuspendedOnData
  | typeof SuspendedOnDeprecatedThrowPromise;

const NotSuspended = 0;
const SuspendedOnError = 1;
const SuspendedOnData = 2;
const SuspendedOnDeprecatedThrowPromise = 4;

const RootInProgress = 0;
const RootInComplete = 1;
const RootCompleted = 2;
const RootDidNotComplete = 3;

let workInProgress: FiberNode | null = null;
let wipRootRenderLane: Lane = NoLane;
let rootDoesHasPassiveEffects: boolean = false;
let workInProgressRootExitStatus: number = RootInProgress;
let workInProgressSuspendedReason: SuspendedReason = NotSuspended;
let workInProgressThrownValue: any = null;

function prepareFreshStack(root: FiberRootNode, lane: Lane) {
  root.finishedLane = NoLane;
  root.finishedWork = null;
  workInProgress = createWorkInProgress(root.current, {});
  wipRootRenderLane = lane;

  workInProgressRootExitStatus = RootInProgress;
  workInProgressSuspendedReason = NotSuspended;
  workInProgressThrownValue = null;
}

function performSyncWorkOnRoot(root: FiberRootNode) {
  const nextLane = getHighestPriorityLane(root.pendingLanes);

  if (nextLane !== SyncLane) {
    ensureRootIsScheduled(root);
    return;
  }

  const exitStatus: RootExitStatus = renderRoot(root, nextLane, false);

  if (exitStatus === RootCompleted) {
    const finishedWork = root.current.alternate;
    root.finishedWork = finishedWork;
    root.finishedLane = nextLane;
    wipRootRenderLane = NoLane;

    // 根据wip fiberNode树中的flags执行具体的DOM操作
    commitRoot(root);
  } else if (exitStatus !== RootInProgress) {
    error('还未实现的同步更新结束状态');
  }
}

function performConcurrentWorkOnRoot(root: FiberRootNode, didTimeout: boolean): any {
  // 保证useEffect回调执行
  const curCallback = root.callbackNode;
  const didFlushPassiveEffect = flushPassiveEffect(root.pendingPassiveEffects);

  if (didFlushPassiveEffect) {
    if (root.callbackNode !== curCallback) {
      return null;
    }
  }

  const lane = getHighestPriorityLane(root.pendingLanes);
  const curCallbackNode = root.callbackNode;

  if (lane === NoLane) {
    return null;
  }

  const needSync = lane === SyncLane || didTimeout;
  // render阶段
  const exitStatus: RootExitStatus = renderRoot(root, lane, !needSync);

  ensureRootIsScheduled(root);

  if (exitStatus === RootInComplete) {
    // 中断
    if (root.callbackNode !== curCallbackNode) {
      return null;
    }

    return performConcurrentWorkOnRoot.bind(null, root);
  }
  if (exitStatus === RootCompleted) {
    const finishedWork = root.current.alternate;
    root.finishedWork = finishedWork;
    root.finishedLane = lane;
    wipRootRenderLane = NoLane;

    // 根据wip fiberNode树中的flags执行具体的DOM操作
    commitRoot(root);
  } else if (exitStatus === RootDidNotComplete) {
    markRootFinished(root, lane);
    error('[performConcurrentWorkOnRoot] 渲染未完成，已清空对应 lane');
  } else {
    error('还未实现的并发更新结束状态');
  }
}

function renderRoot(root: FiberRootNode, lane: Lane, shouldTimeSlice: boolean) {
  log(`[renderRoot] render阶段开始${shouldTimeSlice ? '并发' : '同步'}更新`, root, 'lane:', lane);

  if (wipRootRenderLane !== lane) {
    // 初始化
    prepareFreshStack(root, lane);
  }

  do {
    try {
      if (workInProgressSuspendedReason !== NotSuspended && workInProgress !== null) {
        const thrownValue = workInProgressThrownValue;

        workInProgressSuspendedReason = NotSuspended;
        workInProgressThrownValue = null;

        // unwind
        throwAndUnwindWorkLoop(root, workInProgress, thrownValue, lane);
      }

      if (shouldTimeSlice) {
        workLoopConcurrent();
      } else {
        workLoopSync();
      }
      break;
    } catch (e) {
      warn('workLoop发生错误', e);

      handleThrow(root, e);
    }
  } while (true);

  if (workInProgressRootExitStatus !== RootInProgress) {
    return workInProgressRootExitStatus;
  }

  // 中断执行
  if (shouldTimeSlice && workInProgress !== null) {
    return RootInComplete;
  }
  // render阶段执行完毕
  if (!shouldTimeSlice && workInProgress !== null) {
    error('[renderRoot] render阶段结束时wip===null');
  }

  return RootCompleted;
}

function throwAndUnwindWorkLoop(
  root: FiberRootNode,
  unitOfWork: FiberNode,
  thrownValue: any,
  lane: Lane,
) {
  // 重置FC全局变量
  resetHookOnUnwind();

  // 请求返回后重新触发更新
  throwException(root, thrownValue, lane);

  // unwind
  unwindUnitOfWork(unitOfWork);
}

function unwindUnitOfWork(unitOfWork: FiberNode) {
  let incompleteWork: FiberNode | null = unitOfWork;
  do {
    const next = unwindWork(incompleteWork);

    if (next !== null) {
      next.flags &= HostEffectMask;
      workInProgress = next;
      return;
    }

    const returnFiber = incompleteWork.return as FiberNode;
    if (returnFiber !== null) {
      returnFiber.deletions = null;
    }
    incompleteWork = returnFiber;
    // workInProgress = incompleteWork;
  } while (incompleteWork !== null);

  // 没有 边界 中止unwind流程，一直到root
  workInProgress = null;
  workInProgressRootExitStatus = RootDidNotComplete;
}

function handleThrow(_root: FiberRootNode, thrownValue: any): void {
  // Error Boundary
  if (thrownValue === SuspenseException) {
    workInProgressSuspendedReason = SuspendedOnData;
    thrownValue = getSuspenseThenable();
  } else {
    const isWakeable =
      thrownValue !== null &&
      typeof thrownValue === 'object' &&
      typeof thrownValue.then === 'function';

    workInProgressThrownValue = thrownValue;
    workInProgressSuspendedReason = isWakeable
      ? SuspendedOnDeprecatedThrowPromise
      : SuspendedOnError;
  }
  workInProgressThrownValue = thrownValue;
}

function commitRoot(root: FiberRootNode) {
  const finishedWork = root.finishedWork;

  if (finishedWork === null) {
    return;
  }

  const lane = root.finishedLane;

  log('[commitRoot] commit阶段开始', { lane, finishedWork });

  if (lane === NoLane) {
    error('[commitRoot] finishedLane 不应该是 NoLane');
  }

  // 重置
  root.finishedWork = null;
  root.finishedLane = NoLane;

  markRootFinished(root, lane);

  // 是否有 PassiveEffect
  if (
    (finishedWork.flags & PassiveMask) !== NoFlags ||
    (finishedWork.subtreeFlags & PassiveMask) !== NoFlags
  ) {
    if (!rootDoesHasPassiveEffects) {
      rootDoesHasPassiveEffects = true;

      log('[commitRoot] 调度副作用执行 (PassiveEffect)');

      // 调度副作用
      schedulerCallback(NormalPriority, () => {
        log('[commitRoot] 执行 flushPassiveEffect');

        flushPassiveEffect(root.pendingPassiveEffects);
        return;
      });
    }
  }

  // 判断是否存在三个子阶段需要执行的操作
  const subtreeHasEffect = (finishedWork.subtreeFlags & MutationMask) !== NoFlags;
  const rootHasEffect = (finishedWork.flags & MutationMask) !== NoFlags;

  if (subtreeHasEffect || rootHasEffect) {
    log('[commitRoot] Mutation 阶段开始');
    // beforeMutation (暂略)
    // mutation
    commitMutationEffects(finishedWork, root);

    // Fiber Tree切换
    root.current = finishedWork;

    // layout
    commitLayoutEffects(finishedWork, root);

    log('[commitRoot] Mutation 阶段完成');
  } else {
    root.current = finishedWork;
    log('[commitRoot] 无需执行 Mutation/BeforeMutation，直接切换 root.current');
  }

  rootDoesHasPassiveEffects = false;
  ensureRootIsScheduled(root);

  log('[commitRoot] commit阶段完成\n');
}

function flushPassiveEffect(pendingPassiveEffects: PendingPassiveEffects) {
  group('[flushPassiveEffect] 开始执行 PassiveEffect');

  log('[flushPassiveEffect] 卸载副作用数量:', pendingPassiveEffects.unmount.length);

  let didFlushPassiveEffect = false;

  pendingPassiveEffects.unmount.forEach((effect, i) => {
    log(`  卸载第 ${i + 1} 个effect`);

    didFlushPassiveEffect = true;
    commitHookEffectListUnmount(Passive, effect);
  });
  pendingPassiveEffects.unmount = [];

  log('[flushPassiveEffect] 更新副作用 (destroy) 数量:', pendingPassiveEffects.update.length);

  pendingPassiveEffects.update.forEach((effect, i) => {
    log(`  销毁第 ${i + 1} 个effect`);

    didFlushPassiveEffect = true;
    commitHookEffectListDestroy(Passive | HookHasEffect, effect);
  });

  log('[flushPassiveEffect] 更新副作用 (create) 数量:', pendingPassiveEffects.update.length);

  pendingPassiveEffects.update.forEach((effect, i) => {
    log(`  创建第 ${i + 1} 个effect`);

    didFlushPassiveEffect = true;
    commitHookEffectListCreate(Passive | HookHasEffect, effect);
  });
  pendingPassiveEffects.update = [];

  flushSyncCallbacks();

  groupEnd();
  log('[flushPassiveEffect] PassiveEffect 执行完成\n');

  return didFlushPassiveEffect;
}

function workLoopSync() {
  while (workInProgress !== null) {
    performUnitOfWork(workInProgress);
  }
}

function workLoopConcurrent() {
  while (workInProgress !== null && !unstable_shouldYield()) {
    performUnitOfWork(workInProgress);
  }
}

function performUnitOfWork(fiber: FiberNode) {
  // if (__DEV__) {
  //   console.log('[performUnitOfWork] begin fiber:', fiber);
  // }

  const next = beginWork(fiber, wipRootRenderLane);
  fiber.memoizedProps = fiber.pendingProps;

  if (next === null) {
    completeUnitOfWork(fiber);
  } else {
    workInProgress = next;
  }
}

function completeUnitOfWork(fiber: FiberNode) {
  // if (__DEV__) {
  //   console.log('[completeUnitOfWork] begin fiber:', fiber);
  // }

  let node: FiberNode | null = fiber;

  do {
    completeWork(node);
    const sibling = node.sibling;

    if (sibling !== null) {
      workInProgress = sibling;
      return;
    }
    node = node.return;
    workInProgress = node;
  } while (node !== null);
}

setPerformWork((root) => {
  const lane = getHighestPriorityLane(root.pendingLanes);
  if (lane === SyncLane) {
    return performSyncWorkOnRoot(root);
  }
  return performConcurrentWorkOnRoot(root, false);
});
