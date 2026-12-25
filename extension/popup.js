const statusEl = document.getElementById('status');
const dotEl = document.getElementById('dot');
const textEl = document.getElementById('statusText');
const hintEl = document.getElementById('hint');
const trackEl = document.getElementById('track');
const verEl = document.getElementById('ver');

function refresh() {
  chrome.runtime.sendMessage({ type: 'status' }, (res) => {
    if (res && res.version && verEl) {
      verEl.textContent = `v${res.version}`;
    }
    if (res && res.connected) {
      statusEl.className = 'status ok';
      dotEl.className = 'dot ok';
      textEl.textContent = 'Conectado com o Vortex Code!';
      hintEl.textContent = res.musicTabId
        ? `Aba dedicada de música ativa (#${res.musicTabId}).`
        : 'Ponte ativa. Nenhuma aba de música aberta ainda.';
    } else {
      statusEl.className = 'status off';
      dotEl.className = 'dot off';
      textEl.textContent = 'Aguardando aplicativo Vortex Code';
      hintEl.textContent = 'Abra o Vortex Code no Windows para conectar automaticamente.';
    }
    if (res && res.lastTrack && res.lastTrack.title) {
      trackEl.style.display = 'block';
      const src = res.lastTrack.source === 'spotify' ? 'Spotify' : 'YouTube';
      trackEl.textContent = `${res.lastTrack.playing ? 'Tocando' : 'Pausado'} (${src}): ${res.lastTrack.title}`;
    } else {
      trackEl.style.display = 'none';
    }
  });
}

document.getElementById('reconnect').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'reconnect' }, () => setTimeout(refresh, 450));
});
document.getElementById('yt').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'quick_open_music', url: 'https://www.youtube.com' });
});
document.getElementById('sp').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'quick_open_music', url: 'https://open.spotify.com' });
});
document.getElementById('media').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'music_control', action: 'toggle' }, () => setTimeout(refresh, 250));
});
document.getElementById('prev').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'music_control', action: 'prev' }, () => setTimeout(refresh, 350));
});
document.getElementById('next').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'music_control', action: 'next' }, () => setTimeout(refresh, 350));
});

refresh();
setInterval(refresh, 2000);
