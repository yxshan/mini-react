'use strict';

const React = require('react');
const { render } = require('react-test-renderer');

const flush = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('ReactTestRenderer', () => {
  it('renders host elements into an in-memory tree', async () => {
    const testRenderer = render(React.createElement('div', { className: 'x' }, 'hello'));
    await flush();

    expect(testRenderer.toJSON()).toEqual({
      type: 'div',
      props: { className: 'x', children: 'hello' },
      children: ['hello'],
    });
  });

  it('renders function components and updates state', async () => {
    function App() {
      const [n, setN] = React.useState(1);
      return React.createElement('button', { onClick: () => setN((prev) => prev + 1) }, String(n));
    }

    const testRenderer = render(React.createElement(App));
    await flush();
    const button = testRenderer.container.children[0];

    expect(testRenderer.toJSON()).toEqual({
      type: 'button',
      props: { onClick: expect.any(Function), children: '1' },
      children: ['1'],
    });

    button.props.onClick();
    await flush();

    expect(testRenderer.toJSON()).toEqual({
      type: 'button',
      props: { onClick: expect.any(Function), children: '2' },
      children: ['2'],
    });
  });
});
