import { chromium } from "/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs";
const combos = {
  swiftshader: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  vulkan: ["--headless=new", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"],
  vulkanNoSS: ["--headless=new", "--use-angle=vulkan", "--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan", "--ignore-gpu-blocklist", "--disable-vulkan-surface"],
  egl: ["--headless=new", "--use-gl=egl", "--ignore-gpu-blocklist"],
  angleGl: ["--headless=new", "--use-angle=gl", "--ignore-gpu-blocklist"],
  angleGlEgl: ["--headless=new", "--use-angle=gl-egl", "--ignore-gpu-blocklist"],
};
for (const [name, args] of Object.entries(combos)) {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: "/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome", args, ignoreDefaultArgs: args.includes("--headless=new") ? ["--headless"] : [], timeout: 30000 });
    const page = await browser.newPage();
    const r = await page.evaluate(() => {
      const c = document.createElement("canvas"); const gl = c.getContext("webgl2");
      if (!gl) return "no webgl2";
      const e = gl.getExtension("WEBGL_debug_renderer_info");
      return (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + " | timer=" + !!gl.getExtension("EXT_disjoint_timer_query_webgl2");
    });
    console.log(name, "=>", r);
  } catch (e) { console.log(name, "ERR", String(e).slice(0, 200)); }
  finally { await browser?.close(); }
}
