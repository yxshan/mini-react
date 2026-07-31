import { defaults } from 'jest-config';

export default {
  ...defaults,
  rootDir: process.cwd(),
  moduleNameMapper: {
    '^shared/(.*)$': '<rootDir>/packages/shared/$1',
    '^react-reconciler/src/(.*)$': '<rootDir>/packages/react-reconciler/src/$1',
    '^react/src/(.*)$': '<rootDir>/packages/react/src/$1',
    '^react/jsx-runtime$': '<rootDir>/packages/react/jsx-runtime.ts',
    '^react$': '<rootDir>/packages/react/index.ts',
    '^react-dom/test-utils$': '<rootDir>/packages/react-dom/test-utils.ts',
    '^react-dom/client$': '<rootDir>/packages/react-dom/client.ts',
    '^react-dom$': '<rootDir>/packages/react-dom/index.ts',
    '^react-test-renderer$': '<rootDir>/packages/react-test-renderer/index.ts',
    '^hostConfig$': '<rootDir>/packages/react-reconciler/src/hostConfig.ts',
  },
  modulePathIgnorePatterns: ['<rootDir>/.history'],
  moduleDirectories: [
    // 对于React ReactDom
    'dist/node_modules',
    // 对于第三方依赖
    ...defaults.moduleDirectories,
  ],
  testEnvironment: 'jsdom',
  coverageThreshold: {
    global: {
      statements: 70,
      branches: 70,
      functions: 70,
      lines: 70,
    },
  },
};
