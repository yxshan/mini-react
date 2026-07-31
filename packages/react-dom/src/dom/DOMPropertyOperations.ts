import { Props } from 'shared/ReactTypes';
import { DOMElement } from '../events/SyntheticEvent';

const RESERVED_PROPS = new Set(['children', 'key', 'ref', '__self', '__source']);
const EVENT_NAME_REGEX = /^on[A-Z]/;

function shouldSkipProp(key: string): boolean {
  return RESERVED_PROPS.has(key) || EVENT_NAME_REGEX.test(key);
}

function setProp(node: HTMLElement, key: string, value: unknown) {
  if (key === 'className') {
    node.className = value == null ? '' : String(value);
    return;
  }

  if (key === 'style' && value !== null && typeof value === 'object') {
    const style = value as Record<string, string | number>;
    for (const styleKey in style) {
      node.style.setProperty(styleKey, String(style[styleKey]));
    }
    return;
  }

  if (key === 'dangerouslySetInnerHTML' && value !== null && typeof value === 'object') {
    node.innerHTML = (value as { __html?: string }).__html ?? '';
    return;
  }

  if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected') {
    (node as unknown as Record<string, unknown>)[key] = value;
    return;
  }

  if (value == null || value === false) {
    node.removeAttribute(key);
    return;
  }

  if (value === true) {
    node.setAttribute(key, '');
    return;
  }

  node.setAttribute(key, String(value));
}

function removeProp(node: HTMLElement, key: string) {
  if (key === 'className') {
    node.className = '';
    return;
  }

  if (key === 'style') {
    node.removeAttribute('style');
    return;
  }

  if (key === 'dangerouslySetInnerHTML') {
    node.innerHTML = '';
    return;
  }

  if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected') {
    (node as unknown as Record<string, unknown>)[key] = false;
    return;
  }

  node.removeAttribute(key);
}

export function setInitialProperties(node: DOMElement, props: Props) {
  for (const key in props) {
    if (shouldSkipProp(key)) {
      continue;
    }
    setProp(node as unknown as HTMLElement, key, props[key]);
  }
}

export function diffProperties(node: DOMElement, prevProps: Props | null, nextProps: Props) {
  const nextKeys = new Set(Object.keys(nextProps));

  if (prevProps !== null) {
    for (const key in prevProps) {
      if (!shouldSkipProp(key) && !nextKeys.has(key)) {
        removeProp(node as unknown as HTMLElement, key);
      }
    }
  }

  for (const key in nextProps) {
    if (shouldSkipProp(key)) {
      continue;
    }

    const nextValue = nextProps[key];
    const prevValue = prevProps === null ? undefined : prevProps[key];
    if (!Object.is(prevValue, nextValue)) {
      setProp(node as unknown as HTMLElement, key, nextValue);
    }
  }
}
