const statusEl = document.getElementById('status');
const dotEl = document.getElementById('dot');
const textEl = document.getElementById('statusText');
const hintEl = document.getElementById('hint');

function refresh() {
  chrome.runtime.sendMessage({ type: 'status' }, (res) => {
    if (res && res.connected) {
      statusEl.className = 'status ok';
      dotEl.className = 'dot ok';
      textEl.textContent = 'Conectado com o Vortex Code!';
      hintEl.textContent = 'Ponte ativa com o aplicativo Windows (.exe) na porta 47821.';
    } else {
      statusEl.className = 'status off';
      dotEl.className = 'dot off';
      textEl.textContent = 'Aguardando aplicativo Vortex Code';
      hintEl.textContent = 'Abra o Vortex Code no Windows para conectar automaticamente.';
    }
  });
}

document.getElementById('reconnect').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'reconnect' }, () => setTimeout(refresh, 550));
});
document.getElementById('yt').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'quick_open', url: 'https://www.youtube.com' });
});
document.getElementById('sp').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://open.spotify.com', active: true });
});
document.getElementById('media').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'media_toggle' });
});

refresh();
setInterval(refresh, 2000);
