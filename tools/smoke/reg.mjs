// 与 hooks.mjs 配套：注册解析钩子后再动态加载页面模块。
import { register } from 'node:module';
register('./hooks.mjs', import.meta.url);
