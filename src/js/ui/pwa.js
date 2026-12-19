// PWA 支持：注册 Service Worker（离线缓存）与“安装应用”按钮
import { $ } from '../core/utils.js';

export { initPWA };

const SW_URL = '../sw.js'; // 位于仓库根目录，作用域覆盖根目录与 src/

function isSecureForSW() {
  if (!('serviceWorker' in navigator)) return false;
  const h = location.hostname;
  return location.protocol === 'https:' || h === 'localhost' || h === '127.0.0.1';
}

function registerServiceWorker() {
  if (!isSecureForSW()) return;
  navigator.serviceWorker.register(SW_URL).catch((err) => {
    console.warn('[PWA] Service Worker 注册失败', err);
  });
}

function initInstallButton() {
  const btn = $('btnInstall');
  if (!btn) return;
  // 已作为独立应用运行时无需安装按钮
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (standalone) { btn.classList.add('hidden'); return; }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    btn.classList.add('hidden');
  });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    const promptEvent = deferred;
    deferred = null;
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') btn.classList.add('hidden');
    } catch (err) { /* 忽略 */ }
  });
}

function initPWA() {
  registerServiceWorker();
  initInstallButton();
}
