import { FiberNode } from '../fiber/fiber';
import { popProvider } from '../fiberContext';
import { DidCapture, NoFlags, ShouldCapture } from '../fiber/fiberFlags';
import { popSuspenseHandler } from './suspenseContext';
import { ContextProvider, SuspenseComponent } from '../fiber/workTags';

export function unwindWork(workInProgress: FiberNode) {
  const flags = workInProgress.flags;
  switch (workInProgress.tag) {
    case SuspenseComponent:
      popSuspenseHandler();
      if ((flags & ShouldCapture) !== NoFlags && (flags & DidCapture) === NoFlags) {
        workInProgress.flags = (flags & ~ShouldCapture) | DidCapture;
        return workInProgress;
      }
      return null;

    case ContextProvider: {
      const context = workInProgress.type._context;
      popProvider(context);
      return null;
    }
    default:
      return null;
  }
}
