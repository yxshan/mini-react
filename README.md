# mini-react

一个用于学习 React 内部原理的迷你实现，采用 pnpm monorepo 组织，包含 fiber 协调、hooks、上下文、合成事件、Suspense、DOM 属性 diff 和内存测试宿主。

## 已实现功能

### 渲染与协调

- `createElement`、JSX runtime（`jsx` / `jsxs` / `jsxDEV`）。
- Fiber 双缓冲：`current` 与 `workInProgress`。
- beginWork / completeWork / workLoop。
- bailout 优化。
- 单节点与 keyed 数组协调：复用、新增、删除、移动。
- HostRoot、HostComponent、HostText、Fragment、ContextProvider、Suspense、Offscreen、MemoComponent。

### Hooks

- `useState`：支持函数式连续更新，例如 `+1 +2` 会正确累加。
- `useEffect`：依赖比较、cleanup、卸载时清理。
- `useRef`：对象 ref 与 callback ref。
- `useContext`。
- `useCallback` 与 `useMemo`：包含 deps 长度比较。
- `useTransition`：简化实现。
- `use`：可读取 context，也可读取 thenable 配合 Suspense。

### Context 与 memo

- `createContext` / `Provider`。
- 嵌套 Provider 与消费端更新。
- `memo` 浅比较 props，命中时跳过子组件渲染。

### DOM 与事件

- DOM 属性 diff：`className`、`style`、普通 attribute、布尔属性、`value`、`checked`、`disabled`。
- `dangerouslySetInnerHTML`。
- ref 的 attach / detach。
- 合成事件：`onClick`、`onClickCapture`、`stopPropagation`。
- 事件委托：事件统一绑定到容器。

### Suspense 与调度

- `Suspense` fallback。
- `use(promise)` 挂起与恢复。
- 同步微任务调度与并发宏任务调度（简化实现）。
- 渲染错误不会提交半成品树。

### 测试宿主

- `react-test-renderer`：不依赖 DOM 的内存 HostConfig，可直接测试协调器。
- Jest 覆盖率门槛：Statements / Branches / Functions / Lines 均不低于 70%。

## 项目结构

```text
packages/react             公共 API、JSX、dispatcher
packages/react-reconciler  协调器、调度、hooks、suspense、HostConfig 契约
packages/react-dom         DOM HostConfig、root、事件委托、属性 diff
packages/shared            类型、Symbol、工具、日志
packages/react-test-renderer 内存宿主
demo/test-fc               交互演示台
```

`react-reconciler` 不直接依赖 `react-dom`。宿主通过
`packages/react-reconciler/src/host/HostConfig.ts` 定义接口，再由
`react-dom` 或 `react-test-renderer` 注入实现。

## 命令

```sh
pnpm install
pnpm lint
pnpm lint:check
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build:dev
pnpm demo
pnpm verify
```

`pnpm test` 直接读取 TypeScript 源码，不需要先构建 `dist`。
`pnpm verify` 会执行 lint、typecheck、build、覆盖率测试和 Prettier 检查。

## 运行 Demo

```sh
pnpm demo
```

默认地址为 `http://127.0.0.1:5173/`。演示台覆盖 state、effect、context、memo、
callback、memo、ref、DOM props、合成事件、keyed reconciliation、Suspense 和
transition。

## 日志与渲染错误追踪

日志模块位于 `packages/shared/logger.ts`，协调器、提交阶段和 Suspense 恢复路径都会写入日志。

### 开启控制台日志

```ts
import { setLogEnabled } from 'shared/logger';

setLogEnabled(true);
```

开启后可以看到 render、beginWork、completeWork、commit、passive effect 等关键阶段。

### 订阅日志

即使 `LOG_ENABLED` 为 false，也可以通过 sink 收集日志；`error` 始终会输出到 `console.error`。

```ts
import { clearLogs, getLogs, setLogSink } from 'shared/logger';

const unsubscribe = setLogSink((entry) => {
  console.log(`[mini-react] ${entry.level}`, entry.args);
});

// 渲染出错时，workLoop 的 catch 会写入 error 日志
const logs = getLogs();
clearLogs();
unsubscribe();
```

`LogEntry` 包含：

- `level`：`log`、`warn`、`error`、`group`、`groupEnd`。
- `timestamp`：发生时间。
- `args`：原始参数，可能包含 Fiber、错误对象等。

### 常见排查方式

1. 开启 `setLogEnabled(true)`，观察 render 与 commit 是否成对出现。
2. 订阅 `setLogSink`，筛选 `level === 'error'`。
3. 查看 `getLogs()` 中 error 前后的 fiber 信息，定位是 render 阶段还是 commit 阶段失败。

## 已知限制

- 合成事件目前只注册 `click`。
- `useTransition` 是简化实现，不保证真实可中断调度语义。
- 尚未实现 Error Boundary；渲染异常不会提交半成品树，但会作为错误日志输出。
- `memo` 使用浅比较，未支持自定义 `compare`。

## 开发约定

- 提交信息使用 Conventional Commits。
- 修改 `HostConfig` 接口时，需要同步更新 `react-dom` 与 `react-test-renderer`。
- 新增功能必须补充 `packages/*/src/__tests__/` 下的测试。
