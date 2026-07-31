import type { Props } from 'shared/ReactTypes';
import type { FiberNode } from './fiber/fiber';
import type { Container, HostConfig, Instance, TextInstance } from './host/HostConfig';

let hostConfigImpl: HostConfig | null = null;

export function setHostConfig(config: HostConfig) {
  hostConfigImpl = config;
}

function getHostConfig(): HostConfig {
  if (hostConfigImpl === null) {
    throw new Error('HostConfig 尚未初始化');
  }
  return hostConfigImpl;
}

export type { Container, Instance, TextInstance };

export const createInstance = (type: string, props: Props): Instance => {
  return getHostConfig().createInstance(type, props);
};

export const createTextInstance = (content: string): TextInstance => {
  return getHostConfig().createTextInstance(content);
};

export const appendInitialChild = (parent: Instance | Container, child: Instance) => {
  getHostConfig().appendInitialChild(parent, child);
};

export const appendChildToContainer = (container: Container, child: Instance) => {
  getHostConfig().appendChildToContainer(container, child);
};

export const commitUpdate = (fiber: FiberNode) => {
  getHostConfig().commitUpdate(fiber);
};

export const commitTextUpdate = (textInstance: TextInstance, content: string) => {
  getHostConfig().commitTextUpdate(textInstance, content);
};

export const removeChild = (child: Instance | TextInstance, container: Container) => {
  getHostConfig().removeChild(child, container);
};

export const insertChildToContainer = (child: Instance, container: Container, before: Instance) => {
  getHostConfig().insertChildToContainer(child, container, before);
};

export const scheduleMicroTask = (callback: () => void) => {
  getHostConfig().scheduleMicroTask(callback);
};

export const hideInstance = (instance: Instance) => {
  getHostConfig().hideInstance(instance);
};

export const unhideInstance = (instance: Instance) => {
  getHostConfig().unhideInstance(instance);
};

export const hideTextInstance = (textInstance: TextInstance) => {
  getHostConfig().hideTextInstance(textInstance);
};

export const unhideTextInstance = (textInstance: TextInstance, text: string) => {
  getHostConfig().unhideTextInstance(textInstance, text);
};
