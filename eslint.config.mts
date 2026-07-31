import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parser: tseslint.parser, // ✅ 用 TS 解析器
    },
    rules: {
      // 代码风格类
      semi: ['error', 'always'],
      quotes: ['error', 'single'],
      indent: 'off',
      'no-trailing-spaces': 'error',
      'eol-last': ['error', 'always'],

      // 可读性类
      'no-debugger': 'error',
      curly: ['error', 'all'],

      // 变量相关
      'no-unused-vars': 'warn',
      'no-undef': 'error',
      'prefer-const': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],

      // ES6+ 优化
      'arrow-spacing': ['error', { before: true, after: true }],
    },
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended, // ✅ 展开推荐配置
  {
    files: ['**/__tests__/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    languageOptions: {
      globals: { ...globals.jest },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // 在推荐配置后覆盖规则：把 no-explicit-any 关掉
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    plugins: { prettier },
    rules: {
      'prettier/prettier': 'error',
    },
  },
]);
