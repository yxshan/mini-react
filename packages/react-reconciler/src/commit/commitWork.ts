import {
  appendChildToContainer,
  commitUpdate,
  Container,
  hideInstance,
  hideTextInstance,
  insertChildToContainer,
  Instance,
  removeChild,
  unhideInstance,
  unhideTextInstance,
} from 'hostConfig';
import { FiberNode, FiberRootNode, PendingPassiveEffects } from '../fiber/fiber';
import {
  ChildDeletion,
  Flags,
  LayoutMask,
  MutationMask,
  NoFlags,
  PassiveEffect,
  PassiveMask,
  Placement,
  Ref,
  Update,
  Visibility,
} from '../fiber/fiberFlags';
import {
  ContextProvider,
  FunctionComponent,
  HostComponent,
  HostRoot,
  HostText,
  OffscreenComponent,
  SuspenseComponent,
} from '../fiber/workTags';
import { error, logWithDepth } from 'shared/logger';
import { Effect, FCUpdateQueue } from '../hooks/fiberHooks';
import { HookHasEffect } from '../hooks/hookEffectTags';

// 获取当前节点的描述
function getFiberDesc(fiber: FiberNode) {
  let tag = '';
  switch (fiber.tag) {
    case HostRoot:
      tag = 'HostRoot';
      break;
    case HostComponent:
      tag = `HostComponent(${fiber.type})`;
      break;
    case HostText:
      tag = `HostText("${fiber.stateNode}")`;
      break;
    case FunctionComponent:
      tag = `FunctionComponent(${fiber.type?.name || '匿名函数'})`;
      break;
    case ContextProvider:
      tag = 'ContextProvider';
      break;
    default:
      tag = `Unknown(${fiber.tag})`;
  }
  return `[${tag} key=${fiber.key ?? 'null'} ref=${fiber.ref ?? 'null'}]`;
}

// 计算深度
function getFiberDepth(fiber: FiberNode | null): number {
  let __depth = 0;
  while (fiber?.return) {
    __depth++;
    fiber = fiber.return;
  }
  return __depth;
}

let nextEffect: FiberNode | null = null;

export const commitEffects = (
  phrase: 'motation' | 'layout',
  mask: Flags,
  callback: (fber: FiberNode, root: FiberRootNode) => void,
) => {
  return (finishedWork: FiberNode, root: FiberRootNode) => {
    const phraseName = phrase.slice(0, 1).toUpperCase() + phrase.slice(1);

    logWithDepth(0, `[commit${phraseName}Effects] 开始 commit 阶段`, getFiberDesc(finishedWork));

    nextEffect = finishedWork;

    while (nextEffect !== null) {
      // 向下遍历
      const child: FiberNode | null = nextEffect.child;

      if ((nextEffect.subtreeFlags & mask) !== NoFlags && child !== null) {
        nextEffect = child;
      } else {
        // 向上遍历
        up: while (nextEffect !== null) {
          callback(nextEffect, root);
          const sibling: FiberNode | null = nextEffect.sibling;

          if (sibling !== null) {
            nextEffect = sibling;
            break up;
          }
          nextEffect = nextEffect.return;
        }
      }
    }

    logWithDepth(0, `[commit${phraseName}Effects] 结束 commit 阶段`);
  };
};

const commitMutationEffectsOnFiber = (finishedWork: FiberNode, root: FiberRootNode) => {
  const __depth = getFiberDepth(finishedWork);
  const { flags, tag } = finishedWork;

  logWithDepth(
    __depth,
    '[commitMutationEffectsOnFiber] Fiber:',
    getFiberDesc(finishedWork),
    'Flags:',
    flags,
  );

  if ((flags & Placement) !== NoFlags) {
    logWithDepth(__depth, '  → Placement');

    commitPlacement(finishedWork, __depth + 1);
    finishedWork.flags &= ~Placement;
  }

  if ((flags & Update) !== NoFlags) {
    logWithDepth(__depth, '  → Update');

    commitUpdate(finishedWork);
    finishedWork.flags &= ~Update;
  }

  if ((flags & ChildDeletion) !== NoFlags) {
    logWithDepth(__depth, '  → ChildDeletion', finishedWork.deletions);

    const deletions = finishedWork.deletions;
    if (deletions !== null) {
      deletions.forEach((childDelete) => {
        commitDeletion(childDelete, root, __depth + 1);
      });
    }
    finishedWork.flags &= ~ChildDeletion;
  }

  if ((flags & PassiveEffect) !== NoFlags) {
    logWithDepth(__depth, '  → PassiveEffect');

    // 收集回调
    commitPassiveEffect(finishedWork, root, 'update', __depth + 1);
    finishedWork.flags &= ~PassiveEffect;
  }

  if ((flags & Ref) !== NoFlags && tag === HostComponent) {
    safelyDetachRef(finishedWork);
  }

  if ((flags & Visibility) !== NoFlags && tag === OffscreenComponent) {
    const isHidden = finishedWork.pendingProps.mode === 'hidden';
    hideOrUndhideChildren(finishedWork, isHidden);
    finishedWork.flags &= ~Visibility;
  }
};

function safelyDetachRef(current: FiberNode) {
  const ref = current.ref;

  if (ref !== null) {
    if (typeof ref === 'function') {
      ref(null);
    } else {
      ref.current = null;
    }
  }
}

function hideOrUndhideChildren(finishedWork: FiberNode, isHidden: boolean) {
  findHostSubtreeRoot(finishedWork, (hostRoot) => {
    const instance = hostRoot.stateNode;

    if (hostRoot.tag === HostComponent) {
      if (isHidden) {
        hideInstance(instance);
      } else {
        unhideInstance(instance);
      }
    } else if (hostRoot.tag === HostText) {
      if (isHidden) {
        hideTextInstance(instance);
      } else {
        unhideTextInstance(instance, hostRoot.memoizedProps.content);
      }
    }
  });
}

function findHostSubtreeRoot(
  finishedWork: FiberNode,
  callback: (hostSubtreeRoot: FiberNode) => void,
) {
  let node = finishedWork;
  let hostSubtreeRoot = null;

  while (true) {
    if (node.tag === HostComponent) {
      if (hostSubtreeRoot === null) {
        hostSubtreeRoot = node;
        callback(node);
      }
    } else if (node.tag === HostText) {
      if (hostSubtreeRoot === null) {
        callback(node);
      }
    } else if (
      node.tag === OffscreenComponent &&
      node.pendingProps.mode === 'hidden' &&
      node !== finishedWork
    ) {
      // 什么都不做
    } else if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }

    if (node === finishedWork) {
      return;
    }

    while (node.sibling === null) {
      if (node.return === null || node.return === finishedWork) {
        return;
      }

      if (hostSubtreeRoot === node) {
        hostSubtreeRoot = null;
      }

      node = node.return;
    }

    if (hostSubtreeRoot === node) {
      hostSubtreeRoot = null;
    }

    node.sibling.return = node.return;
    node = node.sibling;
  }
}

const commitLayoutEffectsOnFiber = (finishedWork: FiberNode) => {
  const __depth = getFiberDepth(finishedWork);
  const { flags, tag } = finishedWork;

  logWithDepth(
    __depth,
    '[commitLayoutEffectsOnFiber] Fiber:',
    getFiberDesc(finishedWork),
    'Flags:',
    flags,
  );

  if ((flags & Ref) !== NoFlags && tag === HostComponent) {
    logWithDepth(__depth, '  → Placement');

    safelyAttachRef(finishedWork, __depth);
    finishedWork.flags &= ~Ref;
  }
};

function safelyAttachRef(finishedWork: FiberNode, __depth: number) {
  logWithDepth(__depth, '[safelyAttachRef] Fiber:', getFiberDesc(finishedWork));

  const ref = finishedWork.ref;

  if (ref !== null) {
    const instance = finishedWork.stateNode;

    if (typeof ref === 'function') {
      ref(instance);
    } else {
      ref.current = instance;
    }
  }
}

const commitPlacement = (finishedWork: FiberNode, __depth: number) => {
  logWithDepth(__depth, '[commitPlacement] Fiber:', getFiberDesc(finishedWork));

  const hostParent = getHostParent(finishedWork, __depth);
  const sibling = getHostSibling(finishedWork, __depth);

  if (hostParent !== null) {
    insertOrAppendPlacementNodeIntoContainer(finishedWork, hostParent, sibling, __depth);
  }
};

function getHostParent(fiber: FiberNode, __depth: number): Container | null {
  let parent = fiber.return;

  while (parent) {
    const parentTag = parent.tag;

    if (parentTag === HostComponent) {
      return parent.stateNode as Container;
    }
    if (parentTag === HostRoot) {
      return (parent.stateNode as FiberRootNode).container;
    }
    parent = parent.return;
  }

  logWithDepth(__depth, '[getHostParent] 未找到 host parent', getFiberDesc(fiber));

  return null;
}

function getHostSibling(fiber: FiberNode, __depth: number) {
  let node: FiberNode = fiber;

  findSibling: while (true) {
    while (node.sibling === null) {
      const parent = node.return;

      if (parent === null || parent.tag === HostComponent || parent.tag === HostRoot) {
        return null;
      }
      node = parent;
    }

    node.sibling.return = node.return;
    node = node.sibling;

    while (node.tag !== HostText && node.tag !== HostComponent) {
      if ((node.flags & Placement) !== NoFlags) {
        continue findSibling;
      }

      if (node.child === null) {
        continue findSibling;
      } else {
        node.child.return = node;
        node = node.child;
      }
    }

    if ((node.flags & Placement) === NoFlags) {
      logWithDepth(__depth, '[getHostSibling] 找到 host sibling:', node.stateNode);

      return node.stateNode;
    }
  }
}

function insertOrAppendPlacementNodeIntoContainer(
  finishedWork: FiberNode,
  hostParent: Container,
  before: Instance | undefined,
  __depth: number,
) {
  if (finishedWork.tag === HostComponent || finishedWork.tag === HostText) {
    if (before) {
      insertChildToContainer(finishedWork.stateNode, hostParent, before);
    } else {
      appendChildToContainer(hostParent, finishedWork.stateNode);
    }

    logWithDepth(
      __depth,
      '[insertOrAppendPlacementNodeIntoContainer] 插入节点:',
      finishedWork.stateNode,
      '到',
      hostParent,
      'before:',
      before,
    );

    return;
  }

  let child = finishedWork.child;
  while (child !== null) {
    insertOrAppendPlacementNodeIntoContainer(child, hostParent, before, __depth);
    child = child.sibling;
  }
}

function commitDeletion(childToDelete: FiberNode, root: FiberRootNode, __depth: number) {
  logWithDepth(__depth, '[commitDeletion] 删除 Fiber:', getFiberDesc(childToDelete));

  const rootChildrenToDelete: FiberNode[] = [];

  commitNestedUnmounts(childToDelete, (unmountFiber) => {
    switch (unmountFiber.tag) {
      case HostComponent:
        recordHostChildrenToDelete(rootChildrenToDelete, unmountFiber, __depth + 1);
        safelyDetachRef(unmountFiber);
        return;
      case HostText:
        recordHostChildrenToDelete(rootChildrenToDelete, unmountFiber, __depth + 1);
        return;
      case FunctionComponent:
        commitPassiveEffect(unmountFiber, root, 'unmount', __depth + 1);
        return;
      case ContextProvider:
      case SuspenseComponent:
      case OffscreenComponent:
      case HostRoot:
        break;
      default:
        logWithDepth(__depth + 1, '[commitDeletion] 未处理的 unmount 类型', unmountFiber);

        break;
    }
  });

  if (rootChildrenToDelete.length) {
    const hostParent = getHostParent(childToDelete, __depth + 1);
    if (hostParent !== null) {
      rootChildrenToDelete.forEach((node) => {
        if (!node || !node.stateNode) {
          logWithDepth(__depth + 1, '[commitDeletion] 跳过无 stateNode 的 node', node);
          return;
        }
        try {
          logWithDepth(__depth, '[commitDeletion] removeChild', node.stateNode, 'from', hostParent);

          removeChild(node.stateNode, hostParent);
        } catch (e) {
          logWithDepth(__depth, '[commitDeletion] removeChild 失败，忽略错误', e);
        }
      });
    } else {
      logWithDepth(__depth, '[commitDeletion] hostParent 未找到，跳过 removeChild');
    }
  }
  childToDelete.return = null;
  childToDelete.child = null;
}

function recordHostChildrenToDelete(
  childrenToDelete: FiberNode[],
  unmountFiber: FiberNode,
  __depth: number,
) {
  const lastOne = childrenToDelete[childrenToDelete.length - 1];

  if (!lastOne) {
    childrenToDelete.push(unmountFiber);
  } else {
    let node = lastOne.sibling;
    while (node !== null) {
      if (unmountFiber === node) {
        childrenToDelete.push(unmountFiber);
      }
      node = node.sibling;
    }
  }

  logWithDepth(
    __depth,
    '[recordHostChildrenToDelete] childrenToDelete:',
    childrenToDelete.map((f) => getFiberDesc(f)),
  );
}

function commitNestedUnmounts(root: FiberNode, onCommitUnmount: (fiber: FiberNode) => void) {
  let node = root;
  while (true) {
    onCommitUnmount(node);

    if (node.child !== null) {
      node.child.return = node;
      node = node.child;
      continue;
    }

    if (node === root) {
      return;
    }

    while (node.sibling === null) {
      if (node.return === null || node.return === root) {
        return;
      }
      node = node.return;
    }
    node.sibling.return = node.return;
    node = node.sibling;
  }
}

function commitPassiveEffect(
  fiber: FiberNode,
  root: FiberRootNode,
  type: keyof PendingPassiveEffects,
  __depth: number,
) {
  logWithDepth(__depth, `[commitPassiveEffect] ${type} 阶段`, getFiberDesc(fiber));

  // update/unmount 的条件检查
  if (
    fiber.tag !== FunctionComponent ||
    (type === 'update' && (fiber.flags & PassiveEffect) === NoFlags)
  ) {
    logWithDepth(__depth, '[commitPassiveEffect] 跳过，无效的 fiber 或 flag');

    return;
  }

  const updateQueue = fiber.updateQueue as FCUpdateQueue<any>;
  if (updateQueue !== null) {
    if (updateQueue.lastEffect === null) {
      error('[commitPassiveEffect] 当FC存在PassiveEffect flag时，不应该不存在effect');
    }

    logWithDepth(
      __depth,
      `[commitPassiveEffect] 收集 effect 到 root.pendingPassiveEffects.${type}`,
      updateQueue.lastEffect,
    );

    root.pendingPassiveEffects[type].push(updateQueue.lastEffect as Effect);
  }
}

function commitHookEffectList(
  flags: Flags,
  lastEffect: Effect,
  callback: (effect: Effect) => void,
) {
  let effect = lastEffect.next as Effect;

  logWithDepth(0, `[commitHookEffectList] 遍历 effect 环，flags=${flags}`);

  do {
    if ((effect.tag & flags) === flags) {
      logWithDepth(1, '[commitHookEffectList] 命中 effect:', effect);

      callback(effect);
    } else {
      logWithDepth(1, '[commitHookEffectList] 跳过 effect:', effect);
    }
    effect = effect.next as Effect;
  } while (effect !== lastEffect.next);
}

export const commitMutationEffects = commitEffects(
  'motation',
  MutationMask | PassiveMask,
  commitMutationEffectsOnFiber,
);

export const commitLayoutEffects = commitEffects('layout', LayoutMask, commitLayoutEffectsOnFiber);

export function commitHookEffectListUnmount(flags: Flags, lastEffect: Effect) {
  logWithDepth(0, '[commitHookEffectListUnmount] 开始卸载副作用');

  commitHookEffectList(flags, lastEffect, (effect) => {
    const destroy = effect.destroy;
    if (typeof destroy === 'function') {
      logWithDepth(1, '[commitHookEffectListUnmount] 执行 destroy');

      destroy();
    } else {
      logWithDepth(1, '[commitHookEffectListUnmount] 没有 destroy 函数');
    }
    effect.tag &= ~HookHasEffect;
  });

  logWithDepth(0, '[commitHookEffectListUnmount] 结束卸载副作用');
}

export function commitHookEffectListDestroy(flags: Flags, lastEffect: Effect) {
  logWithDepth(0, '[commitHookEffectListDestroy] 开始销毁副作用');

  commitHookEffectList(flags, lastEffect, (effect) => {
    const destroy = effect.destroy;
    if (typeof destroy === 'function') {
      logWithDepth(1, '[commitHookEffectListDestroy] 执行 destroy');

      destroy();
    } else {
      logWithDepth(1, '[commitHookEffectListDestroy] 没有 destroy 函数');
    }
  });

  logWithDepth(0, '[commitHookEffectListDestroy] 结束销毁副作用');
}

export function commitHookEffectListCreate(flags: Flags, lastEffect: Effect) {
  logWithDepth(0, '[commitHookEffectListCreate] 开始创建副作用');

  commitHookEffectList(flags, lastEffect, (effect) => {
    const create = effect.create;
    if (typeof create === 'function') {
      logWithDepth(1, '[commitHookEffectListCreate] 执行 create');

      effect.destroy = create();
    } else {
      logWithDepth(1, '[commitHookEffectListCreate] 没有 create 函数');
    }
  });

  logWithDepth(0, '[commitHookEffectListCreate] 结束创建副作用');
}
