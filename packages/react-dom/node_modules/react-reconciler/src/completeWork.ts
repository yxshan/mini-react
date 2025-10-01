import { appendInitialChild, Container, createIntance, createTextInstance } from 'hostConfig';
import { FiberNode } from './fiber';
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
} from './workTags';
import { NoFlags, Ref, Update, Visibility } from './fiberFlags';
import { updateFiberProps } from 'react-dom/src/SyntheticEvent';
import { log, warn } from 'shared/logger';
import { popProvider } from './fiberContext';
import { popSuspenseHandler } from './suspenseContext';
import { mergeLanes, NoLanes } from './fiberLanes';

// 递归中的归阶段
export const completeWork = (workInProgress: FiberNode, __depth = 0) => {
  const newProps = workInProgress.pendingProps;
  const current = workInProgress.alternate;

  const indent = '  '.repeat(__depth);
  log(
    `${indent}[completeWork] tag: ${workInProgress.tag}, key: ${workInProgress.key}, flags: ${workInProgress.flags}`,
  );

  switch (workInProgress.tag) {
    case HostComponent:
      if (current !== null && workInProgress.stateNode) {
        log(`${indent}[HostComponent] update props`, newProps);

        // update
        updateFiberProps(workInProgress.stateNode, newProps);

        // 标记Ref
        if (current.ref !== workInProgress.ref) {
          markRef(workInProgress);
        }
      } else {
        log(`${indent}[HostComponent] mount`, workInProgress.type, newProps);

        // mount
        const instance = createIntance(workInProgress.type, newProps);
        appendAllChildren(instance, workInProgress, __depth + 1);
        workInProgress.stateNode = instance;

        // 标记Ref
        if (workInProgress.ref !== null) {
          markRef(workInProgress);
        }
      }
      bubbleProperties(workInProgress, __depth + 1);
      return null;
    case HostText:
      if (current !== null && workInProgress.stateNode) {
        // update
        const oldText = current.memoizedProps.content;
        const newText = newProps.content;
        if (oldText !== newText) {
          markUpdate(workInProgress);

          log(`${indent}[HostText] update text from "${oldText}" to "${newText}"`);
        }
      } else {
        log(`${indent}[HostText] mount text`, newProps.content);

        // mount
        const instance = createTextInstance(newProps.content);
        workInProgress.stateNode = instance;
      }
      bubbleProperties(workInProgress, __depth + 1);
      return null;
    case HostRoot:
    case FunctionComponent:
    case Fragment:
    case OffscreenComponent:
    case MemoComponent:
      bubbleProperties(workInProgress, __depth + 1);
      return null;
    case ContextProvider:
      const context = workInProgress.type._context;
      popProvider(context);
      bubbleProperties(workInProgress, __depth + 1);
      return null;
    case SuspenseComponent:
      popSuspenseHandler();
      const offscreenFiber = workInProgress.child as FiberNode;
      const isHidden = offscreenFiber.pendingProps.mode === 'hidden';
      const currentOffscreenFiber = offscreenFiber.alternate;

      if (currentOffscreenFiber !== null) {
        // update
        const wasHidden = currentOffscreenFiber.pendingProps.mode === 'hidden';

        if (isHidden !== wasHidden) {
          offscreenFiber.flags |= Visibility;
          bubbleProperties(offscreenFiber, __depth + 2);
        }
      } else if (isHidden) {
        offscreenFiber.flags |= Visibility;
        bubbleProperties(offscreenFiber, __depth + 2);
      }
      bubbleProperties(workInProgress, __depth + 1);
      return null;
    default:
      warn(`${indent}completeWork 未处理的情况`, workInProgress);

      break;
  }

  return null;
};

function appendAllChildren(parent: Container, workInProgress: FiberNode, __depth: number) {
  const indent = '  '.repeat(__depth);

  let node = workInProgress.child;

  while (node !== null) {
    if (node.tag === HostComponent || node.tag === HostText) {
      appendInitialChild(parent, node.stateNode);

      log(`${indent}[appendAllChildren] append ${node.tag} to parent`, parent);
    } else if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }

    if (node === workInProgress) {
      return;
    }

    while (node.sibling === null) {
      if (node.return === null || node.return === workInProgress) {
        return;
      }
      node = node.return!;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
}

function bubbleProperties(workInProgress: FiberNode, __depth: number) {
  let subtreeFlags = NoFlags;
  let child = workInProgress.child;
  let newChildLanes = NoLanes;

  while (child !== null) {
    subtreeFlags |= child.subtreeFlags;
    subtreeFlags |= child.flags;

    newChildLanes = mergeLanes(newChildLanes, mergeLanes(child.lanes, child.childLanes));

    child.return = workInProgress;
    child = child.sibling;
  }

  workInProgress.subtreeFlags |= subtreeFlags;
  workInProgress.childLanes = newChildLanes;

  const indent = '  '.repeat(__depth);
  log(
    `${indent}[bubbleProperties] Fiber tag: ${workInProgress.tag}, subtreeFlags: ${workInProgress.subtreeFlags}`,
  );
}

function markUpdate(fiber: FiberNode) {
  fiber.flags |= Update;

  log('[markUpdate] Fiber marked for update', fiber);
}

function markRef(fiber: FiberNode) {
  fiber.flags |= Ref;
}
