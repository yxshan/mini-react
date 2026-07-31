import { Wakeable } from 'shared/ReactTypes';
import { FiberRootNode } from '../fiber/fiber';
import { ShouldCapture } from '../fiber/fiberFlags';
import { Lane } from '../fiber/fiberLanes';
import { pingRoot } from '../reconciler/scheduleWork';
import { getSuspenseHandler } from './suspenseContext';

export function throwException(root: FiberRootNode, value: any, lane: Lane) {
  if (value !== null && typeof value === 'object' && typeof value.then === 'function') {
    const weakable: Wakeable<any> = value;

    const suspenseBoundary = getSuspenseHandler();
    if (suspenseBoundary) {
      suspenseBoundary.flags |= ShouldCapture;
      root.suspendedBoundaries.add(suspenseBoundary);
    }
    attachPingListener(root, weakable, lane);
  }
}

function attachPingListener(root: FiberRootNode, wakeable: Wakeable<any>, lane: Lane) {
  let pingCache = root.pingCache;
  let threadIDs: Set<Lane> | undefined;

  // WeakMap{ wakeable: Set[lane1, lane2, ...]}
  if (pingCache === null) {
    threadIDs = new Set<Lane>();
    pingCache = root.pingCache = new WeakMap<Wakeable<any>, Set<Lane>>();
    pingCache.set(wakeable, threadIDs);
  } else {
    threadIDs = pingCache.get(wakeable);
    if (threadIDs === undefined) {
      threadIDs = new Set<Lane>();
      pingCache.set(wakeable, threadIDs);
    }
  }
  if (!threadIDs.has(lane)) {
    // 第一次进入
    threadIDs.add(lane);

    function ping() {
      if (pingCache !== null) {
        pingCache.delete(wakeable);
      }
      pingRoot(root, lane);
    }
    wakeable.then(ping, ping);
  }
}
