/* 灰烬镇 · ASHEN TOWN — Service Worker（PWA 离线缓存）
 * 策略：
 *   - 页面导航：网络优先，失败时回退到缓存（离线可打开）
 *   - 同源静态资源：缓存优先 + 后台更新（stale-while-revalidate）
 *   - jsDelivr 上的 Three.js 模块：缓存优先（版本固定为 0.170.0，首次加载后离线可用）
 * 发布新版本时修改 VERSION 即可清理旧缓存。
 */
const VERSION = 'ashen-v3';
const CACHE = 'ashen-cache-' + VERSION;

const PRECACHE = [
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',

  './src/index.html',
  './src/manifest.webmanifest',
  './src/styles/base.css',
  './src/styles/overlays.css',
  './src/styles/hud.css',
  './src/styles/touch.css',
  './src/js/main.js',
  './src/js/materials.js',
  './src/js/core/appState.js',
  './src/js/core/config.js',
  './src/js/core/i18n.js',
  './src/js/core/inputState.js',
  './src/js/core/noise.js',
  './src/js/core/rng.js',
  './src/js/core/state.js',
  './src/js/core/utils.js',
  './src/js/textures/canvas.js',
  './src/js/textures/pbr.js',
  './src/js/world/buildWorld.js',
  './src/js/world/buildings.js',
  './src/js/world/collision.js',
  './src/js/world/geometry.js',
  './src/js/world/helpers.js',
  './src/js/world/props.js',
  './src/js/world/worldState.js',
  './src/js/fx/decals.js',
  './src/js/fx/effects.js',
  './src/js/fx/explosionFx.js',
  './src/js/fx/impact.js',
  './src/js/fx/particles.js',
  './src/js/fx/shells.js',
  './src/js/fx/shockRings.js',
  './src/js/fx/tracers.js',
  './src/js/audio/audio.js',
  './src/js/weapons/defs.js',
  './src/js/weapons/viewmodels.js',
  './src/js/weapons/weaponSystem.js',
  './src/js/ai/enemy.js',
  './src/js/ai/enemyModel.js',
  './src/js/ai/enemyTypes.js',
  './src/js/ai/nav.js',
  './src/js/gameplay/explosion.js',
  './src/js/gameplay/gameData.js',
  './src/js/gameplay/grenades.js',
  './src/js/gameplay/player.js',
  './src/js/gameplay/scoring.js',
  './src/js/gameplay/waves.js',
  './src/js/render/lights.js',
  './src/js/render/passes.js',
  './src/js/render/post.js',
  './src/js/render/renderer.js',
  './src/js/render/sky.js',
  './src/js/ui/gamepad.js',
  './src/js/ui/hud.js',
  './src/js/ui/input.js',
  './src/js/ui/menus.js',
  './src/js/ui/pwa.js',
  './src/js/ui/settings.js',
  './src/js/ui/touch.js',
];

// CDN 上的 Three.js 模块（版本固定，安装时一并缓存；个别失败不影响本地缓存）
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
const CDN_PRECACHE = [
  THREE_CDN + 'build/three.module.js',
  THREE_CDN + 'examples/jsm/objects/Sky.js',
  THREE_CDN + 'examples/jsm/postprocessing/EffectComposer.js',
  THREE_CDN + 'examples/jsm/postprocessing/RenderPass.js',
  THREE_CDN + 'examples/jsm/postprocessing/GTAOPass.js',
  THREE_CDN + 'examples/jsm/postprocessing/UnrealBloomPass.js',
  THREE_CDN + 'examples/jsm/postprocessing/OutputPass.js',
  THREE_CDN + 'examples/jsm/postprocessing/Pass.js',
  THREE_CDN + 'examples/jsm/postprocessing/ShaderPass.js',
  THREE_CDN + 'examples/jsm/postprocessing/MaskPass.js',
  THREE_CDN + 'examples/jsm/shaders/CopyShader.js',
  THREE_CDN + 'examples/jsm/shaders/LuminosityHighPassShader.js',
  THREE_CDN + 'examples/jsm/shaders/OutputShader.js',
  THREE_CDN + 'examples/jsm/shaders/GTAOShader.js',
  THREE_CDN + 'examples/jsm/shaders/PoissonDenoiseShader.js',
  THREE_CDN + 'examples/jsm/math/SimplexNoise.js',
  THREE_CDN + 'examples/jsm/utils/BufferGeometryUtils.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
      await Promise.all(CDN_PRECACHE.map((u) => cache.add(new Request(u, { mode: 'cors' })).catch(() => {})));
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('ashen-cache-') && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function putInCache(req, res) {
  if (!res || !res.ok) return;
  const copy = res.clone();
  caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
}

// 页面导航：网络优先，离线回退缓存
async function handleNavigate(req) {
  try {
    const res = await fetch(req);
    putInCache(req, res.clone());
    return res;
  } catch (err) {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    const fallback = path.endsWith('/src') ? './src/index.html' : './index.html';
    const fb = await caches.match(fallback);
    return fb || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      event.respondWith(handleNavigate(req));
      return;
    }
    // 同源静态资源：缓存优先 + 后台更新
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const network = fetch(req).then((res) => {
          putInCache(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // CDN（Three.js）：缓存优先，首次加载后离线可用
  if (url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        putInCache(req, res.clone());
        return res;
      }))
    );
  }
});
