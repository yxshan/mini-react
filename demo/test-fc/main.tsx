import {
  createContext,
  memo,
  Suspense,
  use,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import { createRoot } from 'react-dom/client';

const ctxA = createContext('A0');
const ctxB = createContext('B0');

function App() {
  return (
    <div className='app'>
      <header className='topbar'>
        <div>
          <span className='brand'>mini-react</span>
          <h1>交互演示台</h1>
        </div>
        <div className='topbar-meta'>
          <StatusBadge label='fiber' tone='green' />
          <StatusBadge label='hooks' tone='blue' />
          <StatusBadge label='suspense' tone='amber' />
          <StatusBadge label='events' tone='rose' />
        </div>
      </header>
      <main className='grid'>
        <StatePanel />
        <ContextPanel />
        <MemoPanel />
        <RefPanel />
        <EventsPanel />
        <ReconcilerPanel />
        <SuspensePanel />
        <TransitionPanel />
      </main>
    </div>
  );
}

function StatusBadge({ label, tone }: { label: string; tone: string }) {
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

function Panel({ title, tone, children }: { title: string; tone: string; children: any }) {
  return (
    <section className={`panel panel-${tone}`}>
      <h2>
        <span className='dot' />
        {title}
      </h2>
      <div className='panel-body'>{children}</div>
    </section>
  );
}

function StatePanel() {
  const [count, setCount] = useState(0);
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    setLog((prev) => [...prev.slice(-5), `effect #${count}`]);
    return () => {
      setLog((prev) => [...prev.slice(-5), `cleanup #${count}`]);
    };
  }, [count]);

  return (
    <Panel title='state + effect' tone='green'>
      <div className='counter'>{count}</div>
      <div className='controls'>
        <button onClick={() => setCount((c) => c + 1)}>+1</button>
        <button onClick={() => setCount((c) => c + 2)}>+2</button>
        <button
          onClick={() => {
            setCount((c) => c + 1);
            setCount((c) => c + 2);
          }}
        >
          +3
        </button>
        <button onClick={() => setCount(0)}>reset</button>
      </div>
      <div className='log'>
        {log.map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </div>
    </Panel>
  );
}

function ContextPanel() {
  const [a, setA] = useState('A0');
  const [b, setB] = useState('B0');

  return (
    <Panel title='context' tone='blue'>
      <div className='controls'>
        <button onClick={() => setA((v) => (v === 'A0' ? 'A1' : 'A0'))}>切换 A</button>
        <button onClick={() => setB((v) => (v === 'B0' ? 'B1' : 'B0'))}>切换 B</button>
      </div>
      <ctxA.Provider value={a}>
        <ctxB.Provider value={b}>
          <ContextRead />
        </ctxB.Provider>
      </ctxA.Provider>
    </Panel>
  );
}

function ContextRead() {
  const a = useContext(ctxA);
  const b = useContext(ctxB);

  return (
    <div className='status-line'>
      <span>A: {a}</span>
      <span>B: {b}</span>
    </div>
  );
}

const MemoBox = memo(function MemoBox({ label, onClick }: { label: string; onClick: () => void }) {
  const renders = useRef(0);
  renders.current += 1;

  return (
    <div className='memo-box'>
      <div>{label}</div>
      <button onClick={onClick}>+</button>
      <span>renders {renders.current}</span>
    </div>
  );
});

function MemoPanel() {
  const [count, setCount] = useState(0);
  const [other, setOther] = useState(0);
  const increment = useCallback(() => setCount((c) => c + 1), []);
  const doubled = useMemo(() => count * 2, [count]);

  return (
    <Panel title='memo / useCallback / useMemo' tone='amber'>
      <div className='status-line'>
        <span>parent {count}</span>
        <span>doubled {doubled}</span>
      </div>
      <MemoBox label='stable props' onClick={increment} />
      <button onClick={() => setOther((v) => v + 1)}>parent only {other}</button>
    </Panel>
  );
}

function RefPanel() {
  const ref = useRef(0);
  const [version, setVersion] = useState(0);
  const [attrs, setAttrs] = useState({ disabled: false, mode: 'idle' });

  return (
    <Panel title='ref + dom props' tone='rose'>
      <div className='status-line'>
        <span>ref.current {ref.current}</span>
        <span>version {version}</span>
      </div>
      <div className='controls'>
        <button
          onClick={() => {
            ref.current += 1;
            setVersion((v) => v + 1);
          }}
        >
          bump ref
        </button>
        <button
          onClick={() =>
            setAttrs((prev) => ({
              disabled: !prev.disabled,
              mode: prev.disabled ? 'idle' : 'active',
            }))
          }
        >
          toggle props
        </button>
      </div>
      <button
        className={`dom-target ${attrs.mode}`}
        data-mode={attrs.mode}
        disabled={attrs.disabled}
        style={{ transform: `scale(${1 + version * 0.02})` }}
      >
        target
      </button>
      <div className='status-line'>
        <span>disabled {String(attrs.disabled)}</span>
        <span>data-mode {attrs.mode}</span>
      </div>
      <div className='html-demo' dangerouslySetInnerHTML={{ __html: '<b>innerHTML</b>' }} />
    </Panel>
  );
}

function EventsPanel() {
  const [events, setEvents] = useState<string[]>([]);
  const [stop, setStop] = useState(false);
  const log = (name: string) => setEvents((prev) => [...prev.slice(-5), name]);

  return (
    <Panel title='synthetic events' tone='violet'>
      <button onClick={() => setStop((v) => !v)}>stop {stop ? 'on' : 'off'}</button>
      <div
        className='event-outer'
        onClickCapture={() => log('outer capture')}
        onClick={() => log('outer bubble')}
      >
        <div
          className='event-inner'
          onClickCapture={() => log('inner capture')}
          onClick={(e) => {
            if (stop) {
              e.stopPropagation();
            }
            log('inner bubble');
          }}
        >
          inner
        </div>
      </div>
      <div className='log'>
        {events.map((name, i) => (
          <span key={i}>{name}</span>
        ))}
      </div>
    </Panel>
  );
}

function ReconcilerPanel() {
  const [items, setItems] = useState(['1', '2', '3', '4']);

  return (
    <Panel title='keyed reconciliation' tone='cyan'>
      <div className='controls'>
        <button onClick={() => setItems((prev) => [...prev].sort(() => Math.random() - 0.5))}>
          shuffle
        </button>
        <button onClick={() => setItems((prev) => [...prev, String(prev.length + 1)])}>add</button>
        <button onClick={() => setItems((prev) => prev.slice(0, -1))}>remove</button>
      </div>
      <ul className='keyed-list'>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </Panel>
  );
}

function SuspensePanel() {
  const [request, setRequest] = useState<Promise<string> | null>(null);

  return (
    <Panel title='suspense + use' tone='lime'>
      <button
        onClick={() =>
          setRequest(
            new Promise((resolve) => {
              setTimeout(() => resolve(`resolved ${Date.now() % 10000}`), 900);
            }),
          )
        }
      >
        request
      </button>
      {request === null ? (
        <div className='empty'>no request</div>
      ) : (
        <Suspense fallback={<div className='loading'>loading...</div>}>
          <AsyncResult promise={request} />
        </Suspense>
      )}
    </Panel>
  );
}

function AsyncResult({ promise }: { promise: Promise<string> }) {
  const value = use(promise);
  return <div className='result'>{value}</div>;
}

function TransitionPanel() {
  const [count, setCount] = useState(0);
  const [isPending, start] = useTransition();

  return (
    <Panel title='useTransition' tone='slate'>
      <button onClick={() => start(() => setCount((c) => c + 1))}>transition +1</button>
      <div className='status-line'>
        <span>{isPending ? 'pending' : 'idle'}</span>
        <span>count {count}</span>
      </div>
    </Panel>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />);
