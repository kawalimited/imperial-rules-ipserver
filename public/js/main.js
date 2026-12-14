import { DEFAULT_CFG } from './config.js';
import { clone } from './utils.js';
import { fetchServerStatus } from './services/api.js';
import { renderSite, renderServerStatus, initNavigation } from './modules/navigation.js';
import { initRules } from './modules/rules.js';
import { initFaq } from './modules/faq.js';
import { initAnimations } from './modules/animations.js';

const STATUS_REFRESH_MS = 30_000;

let state = clone(DEFAULT_CFG);
const getState = () => state;

async function refreshServerStatus() {
  try {
    const { res, data } = await fetchServerStatus();
    if (res.ok && data) {
      renderServerStatus(data, state);
    } else {
      renderServerStatus({ ok: false, online: false }, state);
    }
  } catch {
    renderServerStatus({ ok: false, online: false }, state);
  }
}

renderSite(state);
initNavigation(getState);
initRules(getState);
initFaq();
initAnimations();
refreshServerStatus();
setInterval(refreshServerStatus, STATUS_REFRESH_MS);
