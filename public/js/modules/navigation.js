import { $, copyText, esc } from '../utils.js';
import { renderRules } from './rules.js';

export function renderSite(state) {
  document.title = `${state.name} | Java Edition`;
  const br = $('br');
  if (br) {
    br.innerHTML = `<img src="${esc(state.logo)}" alt="Logo ${esc(state.name)}"><span>${esc(state.name)}</span>`;
  }
  if ($('hn')) $('hn').textContent = state.name;
  if ($('ht')) $('ht').textContent = state.tag;
  if ($('s2')) $('s2').textContent = state.address || state.ip;
  if ($('s3')) $('s3').textContent = state.ver || 'Paper 1.20 – 26.3';
  if ($('join_ip')) $('join_ip').textContent = state.address || state.ip;
  if ($('join_port')) $('join_port').textContent = state.port || '19209';
  if ($('join_ver')) $('join_ver').textContent = state.ver || 'Paper 1.20 – 26.3';
  if ($('discord_btn') && state.discord) {
    $('discord_btn').href = state.discord;
  }

  renderRules(state);

  if ($('ft')) {
    $('ft').innerHTML = `<b>${esc(state.name)}</b> · Minecraft Java Edition Roleplay Hardcore. Jangan bagikan password akunmu kepada siapa pun.`;
  }
}

export function sortPlayerNames(names) {
  return [...names].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })
  );
}

function renderPlayerList(statusData) {
  const listEl = $('pl_list');
  if (!listEl) return;

  if (!statusData || statusData.ok === false || !statusData.online) {
    listEl.innerHTML = '<span class="srv-pl-empty">Daftar pemain tidak tersedia.</span>';
    return;
  }

  const players = statusData.players;
  const names = Array.isArray(players?.list) ? players.list : [];

  if (names.length === 0) {
    listEl.innerHTML =
      players?.online === 0
        ? '<span class="srv-pl-empty">Tidak ada pemain yang sedang online.</span>'
        : '<span class="srv-pl-empty">Daftar pemain tidak tersedia.</span>';
    return;
  }

  const sortedNames = sortPlayerNames(names);

  listEl.innerHTML = sortedNames
    .map(
      (name) =>
        `<span class="srv-pl-item"><span class="srv-dot" aria-hidden="true"></span><span class="srv-pl-name">${esc(name)}</span></span>`
    )
    .join('');
}

export function renderServerStatus(statusData, state) {
  const badge = $('s1');
  const ipEl = $('s2');
  const verEl = $('s3');
  const playersEl = $('s4');
  const joinIpEl = $('join_ip');
  const joinPortEl = $('join_port');
  const joinVerEl = $('join_ver');

  const address = statusData?.address || state.address;
  const port = statusData?.port ? String(statusData.port) : state.port;
  const version = state.ver || 'Paper 1.20 – 26.3';

  if (address) {
    state.address = address;
    if (ipEl) ipEl.textContent = address;
    if (joinIpEl) joinIpEl.textContent = address;
  }
  if (port) {
    state.port = port;
    if (joinPortEl) joinPortEl.textContent = port;
  }
  if (verEl) verEl.textContent = version;
  if (joinVerEl) joinVerEl.textContent = version;

  if (!statusData || statusData.ok === false) {
    if (badge) {
      badge.textContent = 'OFFLINE';
      badge.className = 'st st-offline';
    }
    if (playersEl) playersEl.textContent = 'Tidak tersedia';
    renderPlayerList(statusData);
    return;
  }

  if (statusData.online) {
    if (badge) {
      badge.textContent = 'ONLINE';
      badge.className = 'st st-online';
    }
    if (playersEl) {
      const p = statusData.players;
      playersEl.textContent =
        p && typeof p.online === 'number' && typeof p.max === 'number'
          ? `${p.online} / ${p.max}`
          : 'Online';
    }
  } else {
    if (badge) {
      badge.textContent = 'OFFLINE';
      badge.className = 'st st-offline';
    }
    if (playersEl) playersEl.textContent = 'Tidak tersedia';
  }

  renderPlayerList(statusData);
}

function bindCopyButton(btn, getAddress, defaultLabel) {
  if (!btn) return;
  btn.addEventListener('click', () => {
    const address = getAddress();
    if (!address) return;
    copyText(address)
      .then(() => {
        btn.textContent = 'IP Tersalin!';
        setTimeout(() => {
          btn.textContent = defaultLabel;
        }, 1500);
      })
      .catch(() => {});
  });
}

function initPlayerListToggle() {
  const toggleBtn = $('pl_toggle');
  const panel = $('pl_panel');
  if (!toggleBtn || !panel) return;

  toggleBtn.addEventListener('click', () => {
    const isOpen = toggleBtn.getAttribute('aria-expanded') === 'true';
    const nextState = !isOpen;
    toggleBtn.setAttribute('aria-expanded', String(nextState));
    panel.setAttribute('aria-hidden', String(!nextState));
    panel.classList.toggle('is-open', nextState);
  });
}

function initCommunityCards() {
  document.querySelectorAll('.comm-wa-card[data-href]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const url = card.getAttribute('data-href');
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    });
  });
}

export function initNavigation(getState) {
  const getAddress = () => getState().address || getState().ip;
  bindCopyButton($('cip'), getAddress, 'Salin IP Server');
  bindCopyButton($('cip2'), getAddress, 'Copy IP Server');
  initPlayerListToggle();
  initCommunityCards();
}
