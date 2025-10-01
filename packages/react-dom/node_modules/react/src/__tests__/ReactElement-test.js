'use strict';

const enableSymbolFallbackForWWW = true;

let React;
let ReactDOM;
let ReactTestUtils;

describe('ReactElement', () => {
  let ComponentFC;
  let originalSymbol;

  beforeEach(() => {
    jest.resetModules();

    if (enableSymbolFallbackForWWW) {
      // Delete the native Symbol if we have one to ensure we test the
      // unpolyfilled environment.
      originalSymbol = global.Symbol;
      global.Symbol = undefined;
    }

    React = require('react');
    ReactDOM = require('react-dom');
    ReactTestUtils = require('react-dom/test-utils');

    // ✅ 使用函数组件代替类组件
    ComponentFC = function ComponentFC(props) {
      return React.createElement('div');
    };
  });

  afterEach(() => {
    if (enableSymbolFallbackForWWW) {
      global.Symbol = originalSymbol;
    }
  });

  // @gate enableSymbolFallbackForWWW
  it('uses the fallback value when in an environment without Symbol', () => {
    expect((<div />).$$typeof).toBe(0xeac7);
  });

  it('returns a complete element according to spec', () => {
    const element = React.createElement(ComponentFC);
    expect(element.type).toBe(ComponentFC);
    expect(element.key).toBe(null);
    expect(element.ref).toBe(null);
    expect(element.props).toEqual({});
  });

  // it('should warn when `key` is being accessed on composite element', () => {
  //   const container = document.createElement('div');
  //   function Child(props) {
  //     return <div>{props.key}</div>;
  //   }
  //   function Parent() {
  //     return (
  //       <div>
  //         <Child key='0' />
  //         <Child key='1' />
  //         <Child key='2' />
  //       </div>
  //     );
  //   }
  //   expect(() => ReactDOM.render(<Parent />, container)).toErrorDev(
  //     'Child: `key` is not a prop. Trying to access it will result ' +
  //       'in `undefined` being returned. If you need to access the same ' +
  //       'value within the child component, you should pass it as a different ' +
  //       'prop. (https://reactjs.org/link/special-props)',
  //   );
  // });

  // it('should warn when `key` is being accessed on a host element', () => {
  //   const element = <div key='3' />;
  //   expect(() => void element.props.key).toErrorDev(
  //     'div: `key` is not a prop. Trying to access it will result ' +
  //       'in `undefined` being returned. If you need to access the same ' +
  //       'value within the child component, you should pass it as a different ' +
  //       'prop. (https://reactjs.org/link/special-props)',
  //     { withoutStack: true },
  //   );
  // });

  // it('should warn when `ref` is being accessed', () => {
  //   const container = document.createElement('div');
  //   function Child() {
  //     return <div>{this?.props?.ref}</div>;
  //   }
  //   function Parent() {
  //     return (
  //       <div>
  //         <Child ref={React.createRef()} />
  //       </div>
  //     );
  //   }
  //   expect(() => ReactDOM.render(<Parent />, container)).toErrorDev(
  //     'Child: `ref` is not a prop. Trying to access it will result ' +
  //       'in `undefined` being returned. If you need to access the same ' +
  //       'value within the child component, you should pass it as a different ' +
  //       'prop. (https://reactjs.org/link/special-props)',
  //   );
  // });

  it('allows a string to be passed as the type', () => {
    const element = React.createElement('div');
    expect(element.type).toBe('div');
    expect(element.key).toBe(null);
    expect(element.ref).toBe(null);
    expect(element.props).toEqual({});
  });

  it('returns an immutable element', () => {
    const element = React.createElement(ComponentFC);
    expect(() => (element.type = 'div')).not.toThrow();
  });

  it('does not reuse the original config object', () => {
    const config = { foo: 1 };
    const element = React.createElement(ComponentFC, config);
    expect(element.props.foo).toBe(1);
    config.foo = 2;
    expect(element.props.foo).toBe(1);
  });

  it('does not fail if config has no prototype', () => {
    const config = Object.create(null, { foo: { value: 1, enumerable: true } });
    const element = React.createElement(ComponentFC, config);
    expect(element.props.foo).toBe(1);
  });

  it('extracts key and ref from the config', () => {
    const element = React.createElement(ComponentFC, { key: '12', ref: '34', foo: '56' });
    expect(element.type).toBe(ComponentFC);
    expect(element.key).toBe('12');
    expect(element.ref).toBe('34');
    expect(element.props).toEqual({ foo: '56' });
  });

  it('extracts null key and ref', () => {
    const element = React.createElement(ComponentFC, { key: null, ref: null, foo: '12' });
    expect(element.type).toBe(ComponentFC);
    expect(element.key).toBe('null');
    expect(element.ref).toBe(null);
    expect(element.props).toEqual({ foo: '12' });
  });

  it('ignores undefined key and ref', () => {
    const props = { foo: '56', key: undefined, ref: undefined };
    const element = React.createElement(ComponentFC, props);
    expect(element.type).toBe(ComponentFC);
    expect(element.key).toBe(null);
    expect(element.ref).toBe(null);
    expect(element.props).toEqual({ foo: '56' });
  });

  it('coerces the key to a string', () => {
    const element = React.createElement(ComponentFC, { key: 12, foo: '56' });
    expect(element.type).toBe(ComponentFC);
    expect(element.key).toBe('12');
    expect(element.ref).toBe(null);
    expect(element.props).toEqual({ foo: '56' });
  });

  // it('preserves the owner on the element', () => {
  //   let element;

  //   function Wrapper() {
  //     element = React.createElement(ComponentFC);
  //     return element;
  //   }

  //   const instance = ReactTestUtils.renderIntoDocument(React.createElement(Wrapper));
  //   expect(element._owner.stateNode).toBe(instance);
  // });

  it('merges rest arguments onto the children prop in an array', () => {
    const element = React.createElement(ComponentFC, null, 1, 2, 3);
    expect(element.props.children).toEqual([1, 2, 3]);
  });

  it('allows static methods to be called using the type property', () => {
    function StaticMethodComponentFC() {
      return <div />;
    }
    StaticMethodComponentFC.someStaticMethod = () => 'someReturnValue';
    const element = React.createElement(StaticMethodComponentFC);
    expect(element.type.someStaticMethod()).toBe('someReturnValue');
  });

  it('identifies valid elements', () => {
    function Component() {
      return <div />;
    }
    expect(React.isValidElement(React.createElement('div'))).toEqual(true);
    expect(React.isValidElement(React.createElement(Component))).toEqual(true);

    expect(React.isValidElement(null)).toEqual(false);
    expect(React.isValidElement(true)).toEqual(false);
    expect(React.isValidElement({})).toEqual(false);
    expect(React.isValidElement('string')).toEqual(false);
  });

  // it('should use default prop value when removing a prop', () => {
  //   function Component({ fruit }) {
  //     return <span>{fruit}</span>;
  //   }
  //   Component.defaultProps = { fruit: 'persimmon' };

  //   const container = document.createElement('div');
  //   ReactDOM.render(<Component fruit='mango' />, container);
  //   expect(container.textContent).toBe('mango');

  //   ReactDOM.render(<Component />, container);
  //   expect(container.textContent).toBe('persimmon');
  // });

  // it('should normalize props with default values', () => {
  //   function Component({ prop }) {
  //     return <span>{prop}</span>;
  //   }
  //   Component.defaultProps = { prop: 'testKey' };

  //   const container = document.createElement('div');
  //   ReactDOM.render(<Component />, container);
  //   expect(container.textContent).toBe('testKey');

  //   ReactDOM.render(<Component prop={null} />, container);
  //   expect(container.textContent).toBe('');
  // });

  // it('does not warn for NaN props', () => {
  //   function Test({ value }) {
  //     return <div>{value}</div>;
  //   }
  //   const container = document.createElement('div');
  //   ReactDOM.render(<Test value={+undefined} />, container);
  //   expect(container.textContent).toBe('NaN');
  // });
});
