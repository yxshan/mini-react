import { HostComponent, HostText } from 'react-reconciler/src/fiber/workTags';
import type { HostConfig } from 'react-reconciler/src/host/HostConfig';
import type { Props } from 'shared/ReactTypes';

export interface TestTextInstance {
  kind: 'text';
  text: string;
  hidden: boolean;
  parent: TestInstance | TestContainer | null;
}

export interface TestInstance {
  kind: 'instance';
  type: string;
  props: Props;
  children: TestNode[];
  hidden: boolean;
  parent: TestInstance | TestContainer | null;
}

export type TestNode = TestInstance | TestTextInstance;

export interface TestContainer {
  children: TestNode[];
}

type TestParent = TestInstance | TestContainer;

function childrenOf(parent: TestParent): TestNode[] {
  return parent.children;
}

function removeNode(parent: TestParent, child: TestNode) {
  const children = childrenOf(parent);
  const index = children.indexOf(child);
  if (index !== -1) {
    children.splice(index, 1);
  }
}

export const testHostConfig: HostConfig = {
  createInstance(type: string, props: Props): TestInstance {
    return {
      kind: 'instance',
      type,
      props,
      children: [],
      hidden: false,
      parent: null,
    };
  },

  createTextInstance(content: string): TestTextInstance {
    return {
      kind: 'text',
      text: content,
      hidden: false,
      parent: null,
    };
  },

  appendInitialChild(parent, child) {
    const testParent = parent as TestParent;
    const testChild = child as TestNode;
    testChild.parent = testParent;
    childrenOf(testParent).push(testChild);
  },

  appendChildToContainer(container, child) {
    const testContainer = container as TestContainer;
    const testChild = child as TestNode;
    testChild.parent = testContainer;
    testContainer.children.push(testChild);
  },

  commitUpdate(fiber) {
    if (fiber.tag === HostText) {
      const textInstance = fiber.stateNode as TestTextInstance;
      textInstance.text = fiber.memoizedProps.content;
      return;
    }
    if (fiber.tag === HostComponent) {
      (fiber.stateNode as TestInstance).props = fiber.memoizedProps;
    }
  },

  commitTextUpdate(textInstance, content) {
    const testText = textInstance as TestTextInstance;
    testText.text = content;
  },

  removeChild(child, container) {
    removeNode(container as TestParent, child as TestNode);
  },

  insertChildToContainer(child, container, before) {
    const testContainer = container as TestContainer;
    const testChild = child as TestNode;
    const beforeIndex = testContainer.children.indexOf(before as TestNode);
    testChild.parent = testContainer;
    if (beforeIndex === -1) {
      testContainer.children.push(testChild);
    } else {
      testContainer.children.splice(beforeIndex, 0, testChild);
    }
  },

  scheduleMicroTask(callback) {
    queueMicrotask(callback);
  },

  hideInstance(instance) {
    (instance as TestInstance).hidden = true;
  },

  unhideInstance(instance) {
    (instance as TestInstance).hidden = false;
  },

  hideTextInstance(textInstance) {
    (textInstance as TestTextInstance).hidden = true;
  },

  unhideTextInstance(textInstance, text) {
    const testText = textInstance as TestTextInstance;
    testText.hidden = false;
    testText.text = text;
  },
};
