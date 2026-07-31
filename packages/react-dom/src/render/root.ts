import { createContainer, updateContainer } from 'react-reconciler/src/reconciler/fiberReconciler';
import { Container } from '../host/hostConfig';
import { ReactElementType } from 'shared/ReactTypes';
import { initEvent } from '../events/SyntheticEvent';
import { setHostConfig } from 'react-reconciler/src/hostConfig';
import { domHostConfig } from '../host/hostConfig';

export function createRoot(container: Container) {
  setHostConfig(domHostConfig);
  const root = createContainer(container);

  return {
    render(element: ReactElementType) {
      initEvent(container, 'click');
      return updateContainer(element, root);
    },
  };
}
