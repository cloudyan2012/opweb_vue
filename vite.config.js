import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base:"./",
  plugins: [
    vue(),
    // 仅在开发模式加载 devtools，生产构建不打包
    ...(command === 'serve' ? [vueDevTools()] : []),
    AutoImport({
      resolvers: [ElementPlusResolver()],
    }),
    Components({
      resolvers: [ElementPlusResolver()],
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  build: {
    rollupOptions: {
      output: {
        // echarts 单独成块，便于浏览器缓存，不随业务代码频繁失效
        manualChunks(id) {
          if (id.includes('node_modules/echarts') || id.includes('node_modules/zrender')) {
            return 'echarts';
          }
        },
      },
    },
    // echarts 单块压缩后约 557 kB（gzip 189 kB），按需引入后已无法再显著缩小
    chunkSizeWarningLimit: 600,
  },
  server: {
    proxy: {
      // 开发环境下把 /cgi-bin 转发到路由器，保持与线上同源路径一致
      '/cgi-bin': {
        target: 'https://192.168.88.254:10443',
        changeOrigin: true,
        secure: false,
      },
    },
  },
}))
