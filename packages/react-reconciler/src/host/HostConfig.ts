import type { Props } from 'shared/ReactTypes';
import type { FiberNode } from '../fiber/fiber';

export type Container = unknown;
export type Instance = unknown;
export type TextInstance = unknown;

export interface HostConfig {
  createInstance(type: string, props: Props): Instance;
  createTextInstance(content: string): TextInstance;
  appendInitialChild(parent: Instance | Container, child: Instance): void;
  appendChildToContainer(container: Container, child: Instance): void;
  commitUpdate(fiber: FiberNode): void;
  commitTextUpdate(textInstance: TextInstance, content: string): void;
  removeChild(child: Instance | TextInstance, container: Container): void;
  insertChildToContainer(child: Instance, container: Container, before: Instance): void;
  scheduleMicroTask(callback: () => void): void;
  hideInstance(instance: Instance): void;
  unhideInstance(instance: Instance): void;
  hideTextInstance(textInstance: TextInstance): void;
  unhideTextInstance(textInstance: TextInstance, text: string): void;
}
