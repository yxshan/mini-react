import { Container } from 'hostConfig';
import { FiberNode, FiberRootNode } from '../fiber/fiber';
import { HostRoot } from '../fiber/workTags';
import { createUpdate, createUpdateQueue, enqueueUpdate, UpdateQueue } from '../hooks/updateQueue';
import { ReactElementType } from 'shared/ReactTypes';
import { scheduleUpdateOnFiber } from './scheduleWork';
import { requestUpdateLanes } from '../fiber/fiberLanes';
import './workLoop';

export function createContainer(container: Container) {
  const hostRootFiber = new FiberNode(HostRoot, {}, null);
  const root = new FiberRootNode(container, hostRootFiber);
  hostRootFiber.updateQueue = createUpdateQueue();

  return root;
}

export function updateContainer(element: ReactElementType | null, root: FiberRootNode) {
  const hostRootFiber = root.current;
  const lane = requestUpdateLanes();
  const update = createUpdate<ReactElementType | null>(element, lane);
  enqueueUpdate(
    hostRootFiber.updateQueue as UpdateQueue<ReactElementType | null>,
    update,
    hostRootFiber,
    lane,
  );
  scheduleUpdateOnFiber(hostRootFiber, lane);

  return element;
}
