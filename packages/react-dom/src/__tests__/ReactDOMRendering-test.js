'use strict';

const React = require('react');
const ReactDOM = require('react-dom');

const flush = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('ReactDOMRendering', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('applies DOM props and preserves sequential state updates', async () => {
    let clickCount = 0;

    function App() {
      const [n, setN] = React.useState(4);
      return React.createElement(
        'button',
        {
          className: 'x',
          onClick: () => {
            clickCount++;
            setN((prev) => prev + 1);
            setN((prev) => prev + 1);
          },
        },
        `n=${n}`,
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();

    const button = container.querySelector('button');
    expect(button.className).toBe('x');
    expect(button.textContent).toBe('n=4');

    button.click();
    await flush();

    expect(button.textContent).toBe('n=6');
    expect(clickCount).toBe(1);
  });

  it('deletes stale siblings when a single child changes type at the same key', async () => {
    function App() {
      const [toggled, setToggled] = React.useState(false);
      const child = toggled
        ? React.createElement('p', { key: 'a' }, 'p')
        : React.createElement('div', { key: 'a' }, React.createElement('span', { key: 'b' }, 'b'));

      return React.createElement('div', { onClick: () => setToggled(true) }, child);
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();

    expect(container.querySelector('span')).not.toBeNull();
    container.querySelector('div').click();
    await flush();

    expect(container.querySelector('span')).toBeNull();
    expect(container.querySelector('p')).not.toBeNull();
  });

  it('runs capture and bubble handlers and honors stopPropagation', async () => {
    const order = [];

    function App() {
      return React.createElement(
        'div',
        { onClick: () => order.push('outer-bubble') },
        React.createElement(
          'button',
          {
            onClickCapture: () => order.push('button-capture'),
            onClick: (e) => {
              e.stopPropagation();
              order.push('button-bubble');
            },
          },
          'x',
        ),
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();

    container.querySelector('button').click();
    await flush();
    expect(order).toEqual(['button-capture', 'button-bubble']);
  });

  it('applies boolean, value, and innerHTML props', async () => {
    function App({ enabled }) {
      return React.createElement('button', { disabled: enabled, value: 'v' }, 'x');
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { enabled: true }));
    await flush();
    const button = container.querySelector('button');
    expect(button.disabled).toBe(true);
    expect(button.value).toBe('v');

    root.render(React.createElement(App, { enabled: false }));
    await flush();
    expect(button.disabled).toBe(false);

    const htmlRoot = ReactDOM.createRoot(container);
    htmlRoot.render(
      React.createElement('div', {
        dangerouslySetInnerHTML: { __html: '<b>hi</b>' },
      }),
    );
    await flush();
    expect(container.querySelector('b').textContent).toBe('hi');
  });
});
