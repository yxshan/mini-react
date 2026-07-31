import { FiberNode } from 'react-reconciler/src/fiber/fiber';
import { HostComponent, HostText } from 'react-reconciler/src/fiber/workTags';
import { DOMElement, updateFiberProps } from '../events/SyntheticEvent';
import { diffProperties, setInitialProperties } from '../dom/DOMPropertyOperations';
import { Props } from 'shared/ReactTypes';
import { warn } from 'shared/logger';
import type { HostConfig } from 'react-reconciler/src/host/HostConfig';

export type Container = Element;
export type Instance = Element;
export type TextInstance = Text;

export const createInstance = (type: string, props: Props): Instance => {
  const element = document.createElement(type) as unknown;
  setInitialProperties(element as DOMElement, props);
  updateFiberProps(element as DOMElement, props);
  return element as DOMElement;
};

export const appendInitialChild = (parent: Instance | Container, child: Instance) => {
  parent.appendChild(child);
};

export const createTextInstance = (content: string) => {
  return document.createTextNode(content);
};

export const appendChildToContainer = appendInitialChild;

export function commitUpdate(fiber: FiberNode) {
  switch (fiber.tag) {
    case HostText: {
      const text = fiber.memoizedProps.content;
      return commitTextUpdate(fiber.stateNode, text);
    }
    case HostComponent: {
      const instance = fiber.stateNode as DOMElement;
      const prevProps = fiber.alternate === null ? null : fiber.alternate.memoizedProps;
      diffProperties(instance, prevProps, fiber.memoizedProps);
      updateFiberProps(instance, fiber.memoizedProps);
      return;
    }
    default:
      warn('未实现的Update类型', fiber);

      break;
  }
}

export function commitTextUpdate(textInstance: TextInstance, content: string) {
  textInstance.textContent = content;
}

export function removeChild(child: Instance | TextInstance, container: Container) {
  container.removeChild(child);
}

export function insertChildToContainer(child: Instance, container: Container, before: Instance) {
  container.insertBefore(child, before);
}

export const scheduleMicroTask: HostConfig['scheduleMicroTask'] = (callback) => {
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(callback);
  } else if (typeof Promise === 'function') {
    Promise.resolve(null).then(callback);
  } else {
    setTimeout(callback, 0);
  }
};

export function hideInstance(instance: Instance) {
  const style = (instance as HTMLElement).style;
  style.setProperty('display', 'none', 'important');
}

export function unhideInstance(instance: Instance) {
  const style = (instance as HTMLElement).style;
  style.display = '';
}

export function hideTextInstance(textInstance: TextInstance) {
  textInstance.nodeValue = '';
}

export function unhideTextInstance(textInstance: TextInstance, text: string) {
  textInstance.nodeValue = text;
}

export const domHostConfig: HostConfig = {
  createInstance,
  createTextInstance,
  appendInitialChild,
  appendChildToContainer,
  commitUpdate,
  commitTextUpdate,
  removeChild,
  insertChildToContainer,
  scheduleMicroTask,
  hideInstance,
  unhideInstance,
  hideTextInstance,
  unhideTextInstance,
};
