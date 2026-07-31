import { getBaseRollupPlugins, getPackageJSON, resolvePkgPath } from './utils';
import generatePackageJSON from 'rollup-plugin-generate-package-json';
import alias from '@rollup/plugin-alias';
import path from 'path';

const { name, module, peerDependencies } = getPackageJSON('react-dom');
// react-dom包的路径
const pkgPath = resolvePkgPath(name);
// react-dom产物路径
const pkgDistPath = resolvePkgPath(name, true);

export default [
  // react-dom
  {
    input: `${pkgPath}/${module}`,
    output: [
      {
        file: `${pkgDistPath}/index.js`,
        name: 'ReactDOM', // UMD 全局变量
        format: 'umd',
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          scheduler: 'scheduler',
        },
        exports: 'named',
      },
      {
        file: `${pkgDistPath}/client.js`,
        name: 'client',
        format: 'umd',
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          scheduler: 'scheduler',
        },
        exports: 'named',
      },
    ],
    external: [...Object.keys(peerDependencies), 'scheduler'],
    plugins: [
      ...getBaseRollupPlugins(),
      alias({
        entries: {
          hostConfig: path.resolve(resolvePkgPath('react-reconciler'), './src/hostConfig.ts'),
        },
      }),
      generatePackageJSON({
        inputFolder: pkgPath,
        outputFolder: pkgDistPath,
        baseContents: ({ name, description, version }) => ({
          name,
          description,
          version,
          peerDependencies: {
            react: version,
          },
          main: 'index.js',
        }),
      }),
    ],
  },
  // react-test-utils
  {
    input: `${pkgPath}/test-utils.ts`,
    output: [
      {
        file: `${pkgDistPath}/test-utils.js`,
        name: 'testUtils',
        format: 'umd',
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM', // 注意这里要和 UMD 全局变量一致
        },
        exports: 'named',
      },
    ],
    external: ['react', 'react-dom', 'scheduler'],
    plugins: [...getBaseRollupPlugins()],
  },
];
