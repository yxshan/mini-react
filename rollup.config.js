import resolve from '@rollup/plugin-node-resolve';

export default {
  plugins: [
    resolve({
      extensions: ['.js', '.ts', '.jsx', '.tsx'], // 你项目里的文件类型
    }),
  ],
};
