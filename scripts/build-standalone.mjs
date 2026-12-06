import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "dist");
fs.mkdirSync(outDir, { recursive: true });

const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

let html = read("index.html");

const css = [
  read("src/styles/tokens.css"),
  read("src/styles/layout.css"),
  read("src/styles/components.css"),
].join("\n\n");

html = html.replace(
  /<link rel="stylesheet" href="\.\/src\/styles\/tokens\.css(?:\?v=[^"]+)?">\s*<link rel="stylesheet" href="\.\/src\/styles\/layout\.css(?:\?v=[^"]+)?">\s*<link rel="stylesheet" href="\.\/src\/styles\/components\.css(?:\?v=[^"]+)?">/,
  `<style>\n${css}\n</style>`
);

const echartsCode = read("public/vendor/echarts.min.js");
const chinaJson = read("public/data/china.json");
const hsrDataJson = read("public/data/hsr-data.json");

const moduleFiles = [
  "src/utils/safeDom.js",
  "src/utils/lifecycle.js",
  "src/utils/i18n.js",
  "src/data/loader.js",
  "src/algorithms/topology.js",
  "src/modules/motion.js",
  "src/modules/hero.js",
  "src/modules/scenes.js",
  "src/modules/commandMap.js",
  "src/modules/reachability.js",
  "src/modules/analytics.js",
  "src/modules/ledger.js",
  "src/modules/methodology.js",
  "src/main.js",
];

const bundledApp = moduleFiles
  .map((f) => {
    let code = read(f);
    code = code.replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "");
    code = code.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class))/gm, "");
    return `/* === ${f} === */\n${code}`;
  })
  .join("\n\n");

const inlineScripts = `
<script>${echartsCode}</script>
<script>
window.__HSR_OFFLINE_BUNDLE__ = {
  china: ${chinaJson},
  data: ${hsrDataJson}
};
</script>
<script>
(function(){
${bundledApp}
})();
</script>
`;

html = html.replace(
  /<script src="\.\/public\/vendor\/echarts\.min\.js(?:\?v=[^"]+)?"(?:\s+defer)?><\/script>\s*<script type="module" src="\.\/src\/main\.js(?:\?v=[^"]+)?"><\/script>/,
  inlineScripts
);

const outFile = path.join(outDir, "中国高铁网络可视化_离线参赛版.html");
fs.writeFileSync(outFile, html, "utf8");
const mb = (fs.statSync(outFile).size / 1024 / 1024).toFixed(2);
console.log(`Standalone offline build written: ${outFile} (${mb} MB)`);
