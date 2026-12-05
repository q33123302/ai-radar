import { defineConfig } from 'astro/config';
import remarkCjkFriendly from 'remark-cjk-friendly';

// ponytail: 纯静态输出，Cloudflare Pages 免费托管。与主站 dengwolai.com 同一套构建约定。
export default defineConfig({
  site: 'https://ai.dengwolai.com',
  output: 'static',
  build: { format: 'directory' },
  trailingSlash: 'ignore',
  markdown: {
    // 中日文紧贴 ** 时 CommonMark 判不出强调边界，星号会原样漏出。
    remarkPlugins: [remarkCjkFriendly],
  },
});
