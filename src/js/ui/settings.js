// 设置 UI：鼠标灵敏度（可调）与画质按钮 / 灵敏度滑条同步
import { quality } from '../core/appState.js';

export { sensitivity, setSensitivity, syncSettingsUI };

let sensitivity = 1.0;
function setSensitivity(v) { sensitivity = v; }

function syncSettingsUI() {
  document.querySelectorAll('.qbtns[data-role="quality"] .qbtn').forEach((b) => {
    b.classList.toggle('active', b.dataset.q === quality);
  });
  document.querySelectorAll('input[data-role="sens"]').forEach((inp) => {
    if (Math.abs(parseFloat(inp.value) - sensitivity) > 1e-4) inp.value = sensitivity;
  });
  document.querySelectorAll('[data-role="sensVal"]').forEach((el) => {
    el.textContent = Number(sensitivity).toFixed(2);
  });
}
