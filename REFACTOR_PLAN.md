# Mini React 重构与工程治理方案（推荐版）

> 状态：全部实施完成并通过验证。

## 1. 目标定位

按“教学演示 + 工程可维护”双目标设计：

- 保留与 React 源码对应的包结构，便于讲解 fiber、调度、提交等概念。
- 同时让代码可测试、可构建、可被其他项目引用，避免“教错”的简化。

## 2. 核心问题盘点

### 正确性

- DOM 属性没有写入真实节点，`className/style/value/checked` 等全部不生效。
- 连续函数式 `setState` 都从原始 `baseState` 计算，结果错误。
- `react/jsx-runtime` 源码缺失，demo 构建失败。
- 渲染错误路径可能提交半成品树或无限重试。
- ref 更新被忽略，ref 变更不会触发 detach/attach。
- 单节点 key 相同但 type 不同时，旧兄弟节点未全部删除。
- `useEffect/useCallback/useMemo` 的 deps 比较忽略数组长度。
- Suspense handler 栈在 bailout 路径上可能失衡。
- HostRoot 更新队列在渲染开始时被清空，低优先级更新容易丢失。
- fiber lanes 被整体清空，而不是只移除当前 lane。

### 工程与规范

- lint 配置包含不存在的规则 `pefer-constant`，无法启动。
- Jest 依赖先构建 `dist`，干净 checkout 直接跑测试会失败。
- ESLint 文件匹配不含 `.tsx/.jsx`。
- 包清单不完整，`react-reconciler` 的 `module` 指向不存在的 `index.ts`。
- 存在大量拼写与调试残留：`createIntance`、`__porps`、`SynthericEvent`、`motation`。
- 默认开启的日志导致运行时输出极其嘈杂。
- Rollup 存在循环依赖告警。
- 测试只有 ReactElement 一个文件，覆盖严重不足。

## 3. 修复原则

1. 先修正确性，再重构架构。架构重构会改变大量调用路径，若正确性 bug 仍在，回归定位会非常困难。
2. 每个修复独立成可审查的小步骤，不把“修 bug、换目录、改规范”混进同一个 PR。
3. 每一步都以命令验证收尾：`pnpm lint`、`pnpm exec tsc --noEmit`、`pnpm test`、`pnpm build:dev`、demo 构建。

## 4. Phase 0：正确性修复

### 4.1 DOM 属性

- 在 `react-dom` 中新增 `DOMPropertyOperations`，负责初次挂载和更新时 diff props。
- 支持 `className`、`style`、布尔属性、普通 attribute、`value/checked` 等常见属性。
- 更新时先移除已删除属性，再设置新增或变化的属性。
- `commitUpdate` 同时处理 `HostComponent` 和 `HostText`。
- 事件属性继续走合成事件，不直接绑定到 DOM 节点。

### 4.2 状态更新

- `processUpdateQueue` 必须把 `newState` 作为下一次 reducer 的输入。
- 被跳过的低优先级更新要正确保留 baseQueue/baseState。
- HostRoot 不能提前清空 `shared.pending`，要等本次 render 完成后决定是否保留。

### 4.3 运行时入口

- 新增 `packages/react/jsx-runtime.ts`，导出 `jsx` 和 `Fragment`。
- 让 Vite 源码别名和 Rollup 产物都能解析 `react/jsx-runtime`。

### 4.4 提交与错误路径

- `performSyncWorkOnRoot` 只允许 `RootCompleted` 进入 commit。
- 并发路径对 `RootDidNotComplete`、错误状态给出明确处理，避免无限重试。
- 若暂不实现 Error Boundary，至少保证渲染异常不会提交不完整树。

### 4.5 Fiber 复用

- `useFiber`/`createWorkInProgress` 要接收并写入新 element 的 `ref`。
- `completeWork` 根据 `current.ref !== workInProgress.ref` 标记 detach/attach。
- 单节点 key/type 不匹配时调用 `deleteRemainingChild(currentFiber.sibling)`。

### 4.6 Hooks

- `areHookInputsEqual` 先比较 `prevDeps.length === nextDeps.length`。
- 为 `useEffect`、`useCallback`、`useMemo` 增加 deps 变化回归测试。

### 4.7 Suspense

- beginWork 的 bailout 路径与 completeWork 的 pop 必须对称。
- `suspendedLanes/pingedLanes` 只保留真正使用的调度逻辑，删除死代码。

## 5. Phase 1：架构重构

### 5.1 包边界

```text
shared           纯类型、Symbol、工具，禁止 import 业务包
react            公共 API 与 dispatcher 接口
react-reconciler 协调、调度、hooks、suspense，只依赖 HostConfig 接口
react-dom        DOM HostConfig、root、事件委托、DOM 属性 diff
react-test-renderer（可选）内存 HostConfig，用于不依赖 jsdom 的协调器测试
```

### 5.2 HostConfig 契约

- 在 `react-reconciler` 中定义 `HostConfig` 接口，而不是用别名指向 `react-dom` 文件。
- 接口包含：`createInstance`、`createTextInstance`、`appendChild`、`insertBefore`、`removeChild`、`commitUpdate`、`hide/unhide`、`scheduleMicroTask`。
- `react-dom` 实现该接口；测试宿主实现另一个版本。

### 5.3 目录结构

`react-reconciler` 按职责拆分子目录：

```text
src/fiber/       fiber、workTags、flags、lanes
src/reconciler/  beginWork、completeWork、childFibers、workLoop
src/hooks/       fiberHooks、updateQueue、effectTags
src/suspense/    thenable、fiberThrow、unwind、suspenseContext
src/commit/      commitWork
src/host/        HostConfig 类型与内部声明
```

`react-dom` 按职责拆分：

```text
src/host/             HostConfig 实现
src/events/           SyntheticEvent、事件委托
src/render/           createRoot、updateContainer 适配
src/dom/              DOMPropertyOperations
```

### 5.4 包入口与依赖

- 为 `react-reconciler` 补充真实 `index.ts`，导出 `createContainer`、`updateContainer` 和类型。
- 为所有 workspace 包补充 `main/module/types/exports`。
- 明确 `react-reconciler` 对 `react` 的依赖或 peer 依赖，避免隐式解析。
- 移除 `react-dom` 对协调器内部文件的深层 import。

## 6. Phase 2：规范治理

### 6.1 工具链

- 修正 lint 配置：`pefer-constant` 改为 `prefer-const`，文件匹配加入 `.tsx/.jsx`。
- 为 demo/浏览器代码补充浏览器 globals。
- 增加脚本：
  - `typecheck`: `tsc --noEmit`
  - `format:check`: `prettier --check .`
  - `format:write`: `prettier --write .`
  - `test:watch`: `jest --watch`
  - `verify`: lint + typecheck + build + test
- Jest 支持直接解析 TS 源码，不再要求先构建 `dist`。

### 6.2 Git 与协作

- 补全 `.gitignore`：`coverage/`、`.DS_Store`、日志文件。
- 增加 CI workflow：`pnpm install`、`pnpm verify`、demo build。
- 保留 Conventional Commits 和 commitlint。
- 更新 `AGENTS.md`，补充真实可用命令、包边界和测试要求。

### 6.3 代码质量

- 修正全部拼写：`createIntance`、`__porps`、`SynthericEvent`、`motation`。
- 将 `LOG_ENABLED` 默认关闭，或只在显式 debug 模式开启。
- 公共类型减少 `any`，内部实现允许渐进收紧。
- 删除未使用代码：`markRootSuspended`、`getNextLane`、注释掉的 demo 分支。

## 7. 测试策略

| 层           | 测试目标                             | 建议实现           |
| ------------ | ------------------------------------ | ------------------ |
| ReactElement | createElement/JSX 语义               | 现有 Jest + jsdom  |
| Reconciler   | fiber 复用、删除、移动、bailout      | 内存 test renderer |
| Hooks        | setState 顺序、deps、effect 生命周期 | 内存 test renderer |
| DOM          | 属性 diff、ref、事件委托             | jsdom 集成测试     |
| Suspense     | thenable、fallback、ping             | 内存 test renderer |
| Demo         | 源码可直接构建/启动                  | `vite build` 冒烟  |

建议设置覆盖率门槛，例如 `react-reconciler` 和 `react-dom` 不低于 70%，不强制 100%。

## 8. 实施顺序

### M0：正确性修复

1. DOM props + setState 语义 + `jsx-runtime`。
2. ref、reconcile 删除、deps 长度、错误路径、Suspense 栈。
3. 为每个修复补回归测试。

### M1：工程化

1. 修复 lint/Jest/包清单。
2. 增加 typecheck、format、verify 脚本。
3. 增加 CI。

### M2：架构重构

1. 抽出 HostConfig 接口。
2. 拆分 `react-reconciler` 与 `react-dom` 目录。
3. 增加内存 test renderer。
4. 移除深层 import 和循环依赖。

### M3：收尾

1. 更新 README、AGENTS.md、REFACTOR_PLAN 的最终状态。
2. 全量验证：lint、typecheck、test、build、demo build。
3. 逐项核对本文件列出的问题是否关闭。

## 9. 成功标准

- `pnpm lint`、`pnpm exec tsc --noEmit`、`pnpm test`、`pnpm build:dev` 全部通过。
- `vite build demo/test-fc` 通过。
- DOM 属性、连续 setState、ref、deps 变更均有回归测试。
- 干净 checkout 不依赖先构建即可测试。
- 包边界清晰，`react-reconciler` 不依赖 `react-dom`。

## 10. 待确认决策

1. 定位是否采用“教学 + 可维护”双目标？
2. 是否保留四包结构，并新增可选 `react-test-renderer`？
3. 是否按“先修正确性、再工程化、最后重构”的顺序执行？
4. 覆盖率门槛是否接受 70%？

## 11. 默认决策（未收到修正时采用）

1. 定位采用“教学 + 可维护”双目标。
2. 保留 `shared`、`react`、`react-reconciler`、`react-dom` 四包，并新增可选 `react-test-renderer`。
3. 执行顺序采用 M0 正确性、M1 工程化、M2 架构、M3 收尾。
4. 覆盖率门槛采用 70%。

若后续确认选择 A（纯教学）或 B（纯工程），本方案会相应收缩或加强工程化部分，但 M0 的正确性修复清单保持不变。

## 12. 实施状态

- [x] M0：正确性修复与回归测试。
- [x] M1：lint、Jest 源码测试、脚本、CI、包入口与文档。
- [x] M2：`HostConfig` 接口化、依赖注入、包边界入口、`react-dom` 子目录拆分。
- [x] M3：最终全量验证与状态核对。

## 13. 补充完成项

- [x] `react-reconciler` 已按 `fiber/reconciler/hooks/suspense/commit` 子目录拆分。
- [x] Rollup 循环依赖告警已消除。
- [x] Jest 覆盖率门槛 70% 已启用。
- [x] 新增 `react-test-renderer` 内存宿主。
