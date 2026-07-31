import { ReactElementType } from 'shared/ReactTypes';
import {
  createFiberFromFragment,
  createFiberFromOffscreen,
  createWorkInProgress,
  FiberNode,
  OffscreenProps,
} from '../fiber/fiber';
import { processUpdateQueue, UpdateQueue } from '../hooks/updateQueue';
import {
  ContextProvider,
  Fragment,
  FunctionComponent,
  HostComponent,
  HostRoot,
  HostText,
  MemoComponent,
  OffscreenComponent,
  SuspenseComponent,
} from '../fiber/workTags';
import { cloneChildFibers, mountChildFibers, reconcilerChildFibers } from './childFibers';
import { bailoutHook, renderWithHooks } from '../hooks/fiberHooks';
import { includeSomeLanes, Lane, removeLanes } from '../fiber/fiberLanes';
import { log, warn } from 'shared/logger';
import { ChildDeletion, DidCapture, NoFlags, Placement, Ref } from '../fiber/fiberFlags';
import { prepareToReadContext, propagateContextChange, pushProvider } from '../fiberContext';
import { pushSuspenseHandler } from '../suspense/suspenseContext';
import { shallowEqual } from 'shared/shallowEqual';
import { didReceiveUpdateFlag, markWipReceivedUpdate, resetWipReceivedUpdate } from './renderState';

// 递归中的递阶段
export const beginWork = (
  workInProgress: FiberNode,
  renderLane: Lane,
  __depth = 0,
): FiberNode | null => {
  const indent = '  '.repeat(__depth);
  log(
    `${indent}[beginWork] tag: ${workInProgress.tag}, key: ${workInProgress.key}, flags: ${workInProgress.flags}`,
  );

  // bailout策略
  resetWipReceivedUpdate();
  const current = workInProgress.alternate;

  if (current !== null) {
    const oldProps = current.memoizedProps;
    const newProps = workInProgress.pendingProps;

    if (oldProps !== newProps || current.type !== workInProgress.type) {
      markWipReceivedUpdate();
    } else {
      const hasScheduledStateOrContext = checkScheduledUpdateOrContext(current, renderLane);

      if (!hasScheduledStateOrContext) {
        resetWipReceivedUpdate();

        switch (workInProgress.tag) {
          case ContextProvider: {
            const newValue = workInProgress.memoizedProps.value;
            const context = workInProgress.type._context;

            pushProvider(context, newValue);
            break;
          }
          case SuspenseComponent: {
            pushSuspenseHandler(workInProgress);
            break;
          }
        }

        return bailoutOnAlreadyFinishedWork(workInProgress, renderLane);
      }
    }
  }

  workInProgress.lanes = removeLanes(workInProgress.lanes, renderLane);
  const alternate = workInProgress.alternate;
  if (alternate !== null) {
    alternate.lanes = removeLanes(alternate.lanes, renderLane);
  }

  switch (workInProgress.tag) {
    case HostRoot:
      return updateHostRoot(workInProgress, renderLane, __depth + 1);
    case HostComponent:
      return updateHostComponent(workInProgress, __depth + 1);
    case HostText:
      return null;
    case FunctionComponent:
      return updateFunctionComponent(workInProgress, workInProgress.type, renderLane, __depth + 1);
    case Fragment:
      return updateFragment(workInProgress, __depth + 1);
    case ContextProvider:
      return updateContextProvider(workInProgress, renderLane, __depth + 1);
    case SuspenseComponent:
      return updateSuspenseComponent(workInProgress, __depth + 1);
    case OffscreenComponent:
      return updateOffscreenComponent(workInProgress, __depth + 1);
    case MemoComponent:
      return updateMemoComponent(workInProgress, renderLane, __depth + 1);
    default:
      warn(`${indent}beginWork未实现的类型`, workInProgress);

      break;
  }

  return null;
};

function checkScheduledUpdateOrContext(current: FiberNode, renderLane: Lane): boolean {
  const updateLanes = current.lanes;

  if (includeSomeLanes(updateLanes, renderLane)) {
    return true;
  }

  return false;
}

function bailoutOnAlreadyFinishedWork(workInProgress: FiberNode, renderLane: Lane) {
  if (!includeSomeLanes(workInProgress.childLanes, renderLane)) {
    log('[bailoutOnAlreadyFinishedWork] bailout整个子树', workInProgress);
    return null;
  }

  log('[bailoutOnAlreadyFinishedWork] bailout一个fiber', workInProgress);

  cloneChildFibers(workInProgress);

  return workInProgress.child;
}

function updateHostRoot(workInProgress: FiberNode, renderLane: Lane, __depth: number) {
  const baseState = workInProgress.memoizedState;
  const updateQueue = workInProgress.updateQueue as UpdateQueue<Element>;
  const pending = updateQueue.shared.pending;

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateHostRoot] baseState:`, baseState, 'pending:', pending);

  const prevChildren = workInProgress.memoizedState;

  const { memorizedState, baseQueue } = processUpdateQueue(baseState, pending, renderLane);
  updateQueue.shared.pending = baseQueue;
  workInProgress.memoizedState = memorizedState;

  const current = workInProgress.alternate;

  if (current !== null) {
    if (!current.memoizedState) {
      current.memoizedState = memorizedState;
    }
  }

  const nextChildren = workInProgress.memoizedState;

  if (prevChildren === nextChildren) {
    return bailoutOnAlreadyFinishedWork(workInProgress, renderLane);
  }

  reconcileChildren(workInProgress, nextChildren, __depth);

  return workInProgress.child;
}

function updateHostComponent(workInProgress: FiberNode, __depth: number) {
  const nextProps = workInProgress.pendingProps;
  const nextChildren = nextProps.children;

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateHostComponent] type: ${workInProgress.type}, children:`, nextChildren);

  markRef(workInProgress.alternate, workInProgress);
  reconcileChildren(workInProgress, nextChildren, __depth);
  return workInProgress.child;
}

function updateFunctionComponent(
  workInProgress: FiberNode,
  Component: FiberNode['type'],
  renderLane: Lane,
  __depth: number,
) {
  prepareToReadContext(workInProgress, renderLane);

  const nextChildren = renderWithHooks(workInProgress, Component, renderLane);

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateFunctionComponent] children:`, nextChildren);

  const current = workInProgress.alternate;

  if (current !== null && !didReceiveUpdateFlag()) {
    bailoutHook(workInProgress, renderLane);
    return bailoutOnAlreadyFinishedWork(workInProgress, renderLane);
  }

  reconcileChildren(workInProgress, nextChildren, __depth);
  return workInProgress.child;
}

function updateFragment(workInProgress: FiberNode, __depth: number) {
  const nextChildren = workInProgress.pendingProps;

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateFragment] children:`, nextChildren);

  reconcileChildren(workInProgress, nextChildren, __depth);
  return workInProgress.child;
}

function reconcileChildren(
  workInProgress: FiberNode,
  children?: ReactElementType,
  __depth: number = 0,
) {
  const current = workInProgress.alternate;

  const indent = '  '.repeat(__depth);
  log(`${indent}[reconcileChildren] current:`, current, 'children:', children);

  if (current !== null) {
    // update
    workInProgress.child = reconcilerChildFibers(workInProgress, current?.child, children);
  } else {
    // mount
    workInProgress.child = mountChildFibers(workInProgress, null, children);
  }
}

function updateContextProvider(workInProgress: FiberNode, renderLane: Lane, __depth: number) {
  const providerType = workInProgress.type;
  const context = providerType._context;
  const newProps = workInProgress.pendingProps;
  const oldProps = workInProgress.memoizedProps;
  const newValue = newProps.value;

  pushProvider(context, newValue);

  if (oldProps !== null) {
    const oldValue = oldProps.value;

    if (Object.is(oldValue, newValue) && oldProps.children === newProps.children) {
      return bailoutOnAlreadyFinishedWork(workInProgress, renderLane);
    } else {
      propagateContextChange(workInProgress, context, renderLane);
    }
  }

  const nextChildren = newProps.children;

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateContextProvider] children:`, nextChildren);

  reconcileChildren(workInProgress, nextChildren, __depth);
  return workInProgress.child;
}

function updateSuspenseComponent(workInProgress: FiberNode, __depth: number) {
  const current = workInProgress.alternate;
  const nextProps = workInProgress.pendingProps;

  let showFallback = false;
  const didSuspend = (workInProgress.flags & DidCapture) !== NoFlags;
  if (didSuspend) {
    showFallback = true;
    workInProgress.flags &= ~DidCapture;
  }

  const nextPrimaryChildren = nextProps.children;
  const nextFallbackChildren = nextProps.fallback;

  pushSuspenseHandler(workInProgress);

  const indent = '  '.repeat(__depth);
  log(
    `${indent}[updateSuspenseComponent] nextPrimaryChildren:`,
    nextPrimaryChildren,
    'nextFallbackChildren:',
    nextFallbackChildren,
  );

  if (current === null) {
    // mount
    if (showFallback) {
      // 挂起
      return mountSuspenseFallbackChildren(
        workInProgress,
        nextPrimaryChildren,
        nextFallbackChildren,
      );
    } else {
      // 正常
      return mountSuspensePrimaryChildren(workInProgress, nextPrimaryChildren);
    }
  } else {
    // update
    if (showFallback) {
      // 挂起
      return updateSuspenseFallbackChildren(
        workInProgress,
        nextPrimaryChildren,
        nextFallbackChildren,
      );
    } else {
      // 正常
      return updateSuspensePrimaryChildren(workInProgress, nextPrimaryChildren);
    }
  }
}

function mountSuspenseFallbackChildren(
  workInProgress: FiberNode,
  primaryChildren: any,
  fallbackChildren: any,
) {
  const primaryChildProps: OffscreenProps = {
    mode: 'hidden',
    children: primaryChildren,
  };

  const primaryChildFragment = createFiberFromOffscreen(primaryChildProps);
  const fallbackChildFragment = createFiberFromFragment(fallbackChildren, null);

  fallbackChildFragment.flags |= Placement;

  primaryChildFragment.return = workInProgress;
  fallbackChildFragment.return = workInProgress;
  primaryChildFragment.sibling = fallbackChildFragment;
  workInProgress.child = primaryChildFragment;

  return fallbackChildFragment;
}

function mountSuspensePrimaryChildren(workInProgress: FiberNode, primaryChildren: any) {
  const primaryChildProps: OffscreenProps = {
    mode: 'visible',
    children: primaryChildren,
  };

  const primaryChildFragment = createFiberFromOffscreen(primaryChildProps);
  workInProgress.child = primaryChildFragment;
  primaryChildFragment.return = workInProgress;

  return primaryChildFragment;
}

function updateSuspenseFallbackChildren(
  workInProgress: FiberNode,
  primaryChildren: any,
  fallbackChildren: any,
) {
  const current = workInProgress.alternate as FiberNode;
  const currentPrimaryChildFragment = current.child as FiberNode;
  const currentFallbackChildFragment: FiberNode | null = currentPrimaryChildFragment.sibling;

  const primaryChildProps: OffscreenProps = {
    mode: 'hidden',
    children: primaryChildren,
  };

  const primaryChildFragment = createWorkInProgress(currentPrimaryChildFragment, primaryChildProps);
  let fallbackChildFragment;

  if (currentFallbackChildFragment !== null) {
    fallbackChildFragment = createWorkInProgress(currentFallbackChildFragment, fallbackChildren);
  } else {
    fallbackChildFragment = createFiberFromFragment(fallbackChildren, null);
    fallbackChildFragment.flags |= Placement;
  }

  fallbackChildFragment.return = workInProgress;
  primaryChildFragment.return = workInProgress;
  primaryChildFragment.sibling = fallbackChildFragment;
  workInProgress.child = primaryChildFragment;

  return fallbackChildFragment;
}

function updateSuspensePrimaryChildren(workInProgress: FiberNode, primaryChildren: any) {
  const current = workInProgress.alternate as FiberNode;
  const currentPrimaryChildFragment = current.child as FiberNode;
  const currentFallbackChildFragment: FiberNode | null = currentPrimaryChildFragment.sibling;

  const primaryChildProps: OffscreenProps = {
    mode: 'visible',
    children: primaryChildren,
  };

  const primaryChildFragment = createWorkInProgress(currentPrimaryChildFragment, primaryChildProps);
  primaryChildFragment.return = workInProgress;
  primaryChildFragment.sibling = null;
  workInProgress.child = primaryChildFragment;

  if (currentFallbackChildFragment !== null) {
    const deletions = workInProgress.deletions;
    if (deletions === null) {
      workInProgress.deletions = [currentFallbackChildFragment];
      workInProgress.flags |= ChildDeletion;
    } else {
      deletions.push(currentFallbackChildFragment);
    }
  }

  return primaryChildFragment;
}

function updateOffscreenComponent(workInProgress: FiberNode, __depth: number) {
  const nextProps = workInProgress.pendingProps;
  const nextChildren = nextProps.children;

  const indent = '  '.repeat(__depth);
  log(`${indent}[updateOffscreenComponent] children:`, nextChildren);

  reconcileChildren(workInProgress, nextChildren, __depth);

  return workInProgress.child;
}

function updateMemoComponent(workInProgress: FiberNode, renderLane: Lane, __depth: number) {
  // bailout四要素
  // props浅比较
  const current = workInProgress.alternate;
  const nextProps = workInProgress.pendingProps;
  const Component = workInProgress.type.type;

  if (current !== null) {
    const prevProps = current.memoizedProps;

    // state context
    if (!checkScheduledUpdateOrContext(current, renderLane)) {
      // 浅比较props
      if (shallowEqual(prevProps, nextProps) && current.ref === workInProgress.ref) {
        const indent = '  '.repeat(__depth);
        log(`${indent}[updateMemoComponent] current workInProgress is unchanged:`, workInProgress);

        resetWipReceivedUpdate();
        workInProgress.pendingProps = prevProps;

        // 满足四要素
        workInProgress.lanes = current.lanes;
        return bailoutOnAlreadyFinishedWork(workInProgress, renderLane);
      }
    }
  }
  return updateFunctionComponent(workInProgress, Component, renderLane, __depth + 1);
}

function markRef(current: FiberNode | null, workInProgressHook: FiberNode) {
  const ref = workInProgressHook.ref;

  if ((current === null && ref !== null) || (current !== null && current.ref !== ref)) {
    workInProgressHook.flags |= Ref;
  }
}
