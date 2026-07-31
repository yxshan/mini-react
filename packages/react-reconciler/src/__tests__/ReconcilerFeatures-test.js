'use strict';

const React = require('react');
const ReactDOM = require('react-dom');

const flush = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('ReconcilerFeatures', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('renders and updates context values', async () => {
    const ctx = React.createContext('default');

    function Consumer() {
      return React.createElement('span', null, React.useContext(ctx));
    }

    function App({ value }) {
      return React.createElement(ctx.Provider, { value }, React.createElement(Consumer));
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { value: 'v1' }));
    await flush();
    expect(container.textContent).toBe('v1');

    root.render(React.createElement(App, { value: 'v2' }));
    await flush();
    expect(container.textContent).toBe('v2');
  });

  it('reorders keyed children', async () => {
    function App({ reverse }) {
      const items = [1, 2, 3].map((i) => React.createElement('li', { key: i }, String(i)));
      return React.createElement('ul', null, reverse ? items.slice().reverse() : items);
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { reverse: false }));
    await flush();
    expect(Array.from(container.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      '1',
      '2',
      '3',
    ]);

    root.render(React.createElement(App, { reverse: true }));
    await flush();
    expect(Array.from(container.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      '3',
      '2',
      '1',
    ]);
  });

  it('bails out memo components when props are unchanged', async () => {
    let renderCount = 0;

    const MemoComponent = React.memo(function MemoComponent({ label }) {
      renderCount++;
      return React.createElement('div', null, label);
    });

    function App() {
      return React.createElement(MemoComponent, { label: 'x' });
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    expect(renderCount).toBe(1);

    root.render(React.createElement(App));
    await flush();
    expect(renderCount).toBe(1);
  });

  it('recomputes useMemo only when deps change', async () => {
    let computeCount = 0;

    function App({ dep }) {
      const value = React.useMemo(() => {
        computeCount++;
        return dep * 2;
      }, [dep]);
      return React.createElement('span', null, String(value));
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { dep: 1 }));
    await flush();
    expect(container.textContent).toBe('2');
    expect(computeCount).toBe(1);

    root.render(React.createElement(App, { dep: 1 }));
    await flush();
    expect(computeCount).toBe(1);

    root.render(React.createElement(App, { dep: 2 }));
    await flush();
    expect(container.textContent).toBe('4');
    expect(computeCount).toBe(2);
  });

  it('reads context through use and keeps refs stable', async () => {
    const ctx = React.createContext('ctx');
    let refValue = 0;

    function App() {
      const ref = React.useRef(0);
      const value = React.use(ctx);
      ref.current++;
      refValue = ref.current;
      return React.createElement('span', null, `${value}${ref.current}`);
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(ctx.Provider, { value: 'ctx' }, React.createElement(App)));
    await flush();
    expect(container.textContent).toBe('ctx1');

    root.render(React.createElement(ctx.Provider, { value: 'ctx' }, React.createElement(App)));
    await flush();
    expect(container.textContent).toBe('ctx2');
    expect(refValue).toBe(2);
  });

  it('runs effects on every render when deps are omitted', async () => {
    let effectRuns = 0;

    function App() {
      React.useEffect(() => {
        effectRuns++;
      });
      return React.createElement('div', null, 'x');
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    root.render(React.createElement(App));
    await flush();
    expect(effectRuns).toBe(2);
  });

  it('keeps useCallback stable when deps match', async () => {
    let latestCallback;

    function App({ n }) {
      latestCallback = React.useCallback(() => n, [n]);
      return React.createElement('div', null, String(n));
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { n: 1 }));
    await flush();
    const firstCallback = latestCallback;

    root.render(React.createElement(App, { n: 1 }));
    await flush();
    expect(latestCallback).toBe(firstCallback);

    root.render(React.createElement(App, { n: 2 }));
    await flush();
    expect(latestCallback).not.toBe(firstCallback);
  });

  it('updates context consumers when provider children change', async () => {
    const ctx = React.createContext('v');
    let childRenders = 0;

    function Child({ label }) {
      childRenders++;
      return React.createElement('div', null, label);
    }

    function App({ label }) {
      return React.createElement(
        ctx.Provider,
        { value: 'v' },
        React.createElement(Child, { label }),
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { label: 'a' }));
    await flush();
    root.render(React.createElement(App, { label: 'b' }));
    await flush();
    expect(container.textContent).toBe('b');
    expect(childRenders).toBe(2);
  });

  it('supports useTransition start callback', async () => {
    function App() {
      const [isPending, start] = React.useTransition();
      return React.createElement(
        'button',
        { onClick: () => start(() => {}) },
        isPending ? 'pending' : 'idle',
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    expect(container.textContent).toBe('idle');

    container.querySelector('button').click();
    await flush();
    expect(container.textContent).toBe('idle');
  });

  it('updates and removes DOM attributes', async () => {
    function App({ styled }) {
      return React.createElement(
        'div',
        {
          className: styled ? 'a' : null,
          'data-x': styled ? '1' : undefined,
          style: styled ? { color: 'red' } : undefined,
        },
        'x',
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App, { styled: true }));
    await flush();

    const div = container.querySelector('div');
    expect(div.className).toBe('a');
    expect(div.getAttribute('data-x')).toBe('1');
    expect(div.style.color).toBe('red');

    root.render(React.createElement(App, { styled: false }));
    await flush();

    expect(div.className).toBe('');
    expect(div.getAttribute('data-x')).toBeNull();
    expect(div.style.color).toBe('');
  });

  it('shows Suspense fallback and resumes after resolution', async () => {
    let resolvePromise;
    const promise = new Promise((resolve) => {
      resolvePromise = resolve;
    });

    function AsyncValue() {
      const value = React.use(promise);
      return React.createElement('span', null, String(value));
    }

    function App() {
      return React.createElement(
        React.Suspense,
        { fallback: React.createElement('div', null, 'loading') },
        React.createElement(AsyncValue),
      );
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    expect(container.textContent).toBe('loading');

    resolvePromise('done');
    await flush();
    expect(container.textContent).toBe('done');
  });

  it('recomputes useMemo on every render when deps are omitted', async () => {
    let computeCount = 0;

    function App() {
      React.useMemo(() => {
        computeCount++;
        return 'x';
      });
      return React.createElement('div', null, 'x');
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    root.render(React.createElement(App));
    await flush();
    expect(computeCount).toBe(2);
  });
});
