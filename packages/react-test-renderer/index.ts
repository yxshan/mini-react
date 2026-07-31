import { createContainer, updateContainer } from 'react-reconciler/src/reconciler/fiberReconciler';
import { setHostConfig } from 'react-reconciler/src/hostConfig';
import { ReactElementType } from 'shared/ReactTypes';
import { TestContainer, TestNode, testHostConfig } from './src/hostConfig';

function serializeNode(node: TestNode): unknown {
  if (node.kind === 'text') {
    return node.text;
  }

  return {
    type: node.type,
    props: node.props,
    children: node.children.map(serializeNode),
  };
}

function serializeContainer(container: TestContainer): unknown {
  if (container.children.length === 1) {
    return serializeNode(container.children[0]);
  }
  return container.children.map(serializeNode);
}

export interface TestRenderer {
  container: TestContainer;
  root: unknown;
  toJSON(): unknown;
}

export function render(element: ReactElementType): TestRenderer {
  setHostConfig(testHostConfig);
  const container: TestContainer = { children: [] };
  const root = createContainer(container);
  updateContainer(element, root);

  return {
    container,
    root,
    toJSON() {
      return serializeContainer(container);
    },
  };
}
