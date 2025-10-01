import {
  useState,
  useEffect,
  useTransition,
  useRef,
  createContext,
  useContext,
  Suspense,
  use,
  memo,
  useCallback,
  useMemo,
} from 'react';
import { createRoot } from 'react-dom/client';

const jsx = <span>mini-react</span>;

const ctxA = createContext('default A');
const ctxB = createContext('default B');

function App() {
  const [num, setNum] = useState(4);
  const [tab, setTab] = useState('home');
  const [show, setShow] = useState(false);

  useEffect(() => {
    console.log('app mount');
  }, []);

  useEffect(() => {
    console.log('num change create', num);

    return () => console.log('num change destroy', num);
  }, [num]);

  useEffect(() => {
    // 1 秒后触发挂起 → fallback
    setTimeout(() => setShow(true), 1000);
  }, []);

  // const arr =
  //   num % 2 === 0
  //     ? [<li key='1'>1</li>, <li key='2'>2</li>, <li key='3'>3</li>]
  //     : [<li key='3'>3</li>, <li key='2'>2</li>, <li key='1'>1</li>];

  return (
    // <div
    //   onClick={() => {
    //     setNum((prev) => prev + 1);
    //     setNum((prev) => prev + 2);
    //     setNum((prev) => prev + 3);
    //   }}
    // >
    //   <div>
    //     <ul>
    //       <li>4</li>
    //       <li>5</li>
    //       <>{arr}</>
    //     </ul>
    //   </div>
    //   <>{num}</>
    //   <>{num === 4 ? <Child /> : <div>noop</div>}</>
    // </div>

    <div>
      <>
        <b>useContext</b>
        <ctxA.Provider value={'A0'}>
          <ctxB.Provider value={'B0'}>
            <ctxA.Provider value={'A1'}>
              <ContextCpn />
            </ctxA.Provider>
          </ctxB.Provider>
          <ContextCpn />
        </ctxA.Provider>
      </>
      <hr />
      {/* <>
        <b>Suspense</b>
        <Suspense fallback={<div>loading...</div>}>
          {show ? <SuspenseCpn id={0} timeout={1000} /> : <div>主内容先出现</div>}
        </Suspense>
      </>
      <hr /> */}
      <>
        <TabButton key='home' isActive={tab === 'home'} action={() => setTab('home')}>
          首页
        </TabButton>
        <TabButton key='blog' isActive={tab === 'blog'} action={() => setTab('blog')}>
          博客 (slow)
        </TabButton>
        <TabButton key='about' isActive={tab === 'about'} action={() => setTab('about')}>
          关于
        </TabButton>
        <TabButton key='memo' isActive={tab === 'memo'} action={() => setTab('memo')}>
          memo函数
        </TabButton>
        <TabButton
          key='useCallback'
          isActive={tab === 'useCallback'}
          action={() => setTab('useCallback')}
        >
          useCallback函数
        </TabButton>
        <TabButton key='useMemo' isActive={tab === 'useMemo'} action={() => setTab('useMemo')}>
          useMemo函数
        </TabButton>

        {tab === 'home' && (
          <div>
            <ul onClick={() => setNum(10)}>
              {new Array(num).fill(0).map((_, i) => {
                return <li key={i}>{i}</li>;
              })}
            </ul>
          </div>
        )}
        {tab === 'blog' && (
          <div>
            <ul className='items'>
              {new Array(50).fill(0).map((_, index) => {
                return <SlowPost key={index} index={index} />;
              })}
            </ul>
          </div>
        )}
        {tab === 'about' && <Child />}
        {tab === 'memo' && <MemoCpn />}
        {tab === 'useCallback' && <UsecallbackCpn />}
        {tab === 'useMemo' && <UseMemoCpn />}
      </>
    </div>
  );
}

function TabButton({
  action,
  children,
  isActive,
}: {
  action: () => void;
  children: any;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  if (isActive) {
    return <b>{children}</b>;
  }
  if (isPending) {
    return <b className='pending'>{children}</b>;
  }
  return (
    <button
      onClick={() => {
        startTransition(async () => {
          await action();
        });
      }}
    >
      {children}
    </button>
  );
}

function SlowPost({ index }: { index: number }) {
  const startTime = performance.now();
  while (performance.now() - startTime < 1) {
    // 每个 item 都等待 1 毫秒以模拟极慢的代码。
  }

  return <li className='item'>Post #{index + 1}</li>;
}

function Child() {
  const [isDel, setIsDel] = useState(false);
  const divRef = useRef(null);

  console.warn('render divRef:', divRef.current);

  useEffect(() => {
    console.log('child mount');
    console.log('isDel:', isDel);
    console.warn('useEffect divRef', divRef.current);

    return () => console.log('child unmount');
  }, []);

  return (
    <div ref={divRef} onClick={() => setIsDel(true)}>
      <span>click me:counter or not</span>
      {isDel ? <div>nothing</div> : <Counter />}
    </div>
  );
}

function Counter() {
  const ref = useRef(0);

  function handleClick() {
    ref.current = ref.current + 1;
    alert('You clicked ' + ref.current + ' times!');
  }

  return (
    <button ref={(dom) => console.warn('dom is', dom)} onClick={handleClick}>
      点击！
    </button>
  );
}

const MemoCpn = memo(function ({ onClick }) {
  console.warn('[MemoCpn] render');

  return (
    <div>{onClick ? <div onClick={() => onClick()}>UsecallbackCpn</div> : <div>memo</div>}</div>
  );
});

function UsecallbackCpn() {
  const [num, update] = useState(0);
  console.warn('[UsecallbackCpn] render', num);

  const addOne = useCallback(() => update((num) => num + 1), []);

  return (
    <div>
      <MemoCpn onClick={addOne} />
      {num}
    </div>
  );
}

function UseMemoCpn() {
  const [num, update] = useState(0);
  console.warn('[UseMemoCpn] render');

  const Cpn = useMemo(() => <ExpressiveCpn />, []);

  return (
    <div onClick={() => update(num + 1)}>
      <p>{num}</p>
      {Cpn}
    </div>
  );
}

function ExpressiveCpn() {
  console.warn('[ExpressiveCpn] render');

  return <div>ExpressiveCpn</div>;
}

function ContextCpn() {
  const a = useContext(ctxA);
  const b = useContext(ctxB);

  return (
    <div>
      A:{a},B:{b}
    </div>
  );
}

const delay = (t: number) =>
  new Promise((r) => {
    setTimeout(r, t);
  });

const cachePool: any[] = [];

function fetchData(id: number, timeout: number) {
  const cache = cachePool[id];
  if (cache) {
    return cache;
  }
  return (cachePool[id] = delay(timeout).then(() => {
    return { data: Math.random() * 1000 };
  }));
}

function SuspenseCpn({ id, timeout }: { id: number; timeout: number }) {
  const [num, updateNum] = useState(0);

  const { data } = use(fetchData(id, timeout));

  if (num !== 0 && num % 5 === 0) {
    cachePool[id] = null;
  }

  useEffect(() => {
    console.log('effect create');
    return () => console.log('effect destroy');
  }, []);

  return (
    <ul onClick={() => updateNum(num + 1)}>
      <li>ID: {id}</li>
      <li>随机数: {data}</li>
      <li>状态: {num}</li>
    </ul>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />);

console.log(<App />);
console.log(jsx);
