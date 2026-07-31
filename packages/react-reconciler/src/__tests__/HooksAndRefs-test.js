'use strict';

const React = require('react');
const ReactDOM = require('react-dom');

const flush = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('HooksAndRefs', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('reruns effects when dependency array length changes', async () => {
    let effectRuns = 0;

    function App() {
      const [n, setN] = React.useState(0);
      React.useEffect(
        () => {
          effectRuns++;
        },
        n === 0 ? [1] : [1, 2],
      );

      return React.createElement('button', { onClick: () => setN(1) }, 'go');
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();
    expect(effectRuns).toBe(1);

    container.querySelector('button').click();
    await flush();
    expect(effectRuns).toBe(2);
  });

  it('detaches the old ref and attaches the new ref on update', async () => {
    const refCalls = [];

    function App() {
      const [phase, setPhase] = React.useState(0);
      const ref =
        phase === 0 ? (node) => refCalls.push(['a', node]) : (node) => refCalls.push(['b', node]);

      return React.createElement('div', { ref, onClick: () => setPhase(1) }, 'x');
    }

    const root = ReactDOM.createRoot(container);
    root.render(React.createElement(App));
    await flush();

    container.querySelector('div').click();
    await flush();

    expect(refCalls).toContainEqual(['a', null]);
    expect(refCalls.some(([name, node]) => name === 'b' && node !== null)).toBe(true);
  });
});
