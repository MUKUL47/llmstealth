import base from "/home/mukul/mukul/llm-stealth/game/apps/web/vite.config.ts";
export default { ...base, root: "/home/mukul/mukul/llm-stealth/game/apps/web", server: { ...base.server, port: 8891, hmr: false, watch: { ignored: ["**/*"] } } };
