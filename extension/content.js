chrome.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === 'media_toggle') {
    const media = document.querySelector('video, audio');
    if (media) {
      if (media.paused) media.play().catch(() => {});
      else media.pause();
    }
  }
  if (msg.type === 'scroll') {
    window.scrollBy({
      top: msg.direction === 'up' ? -560 : 560,
      behavior: 'smooth',
    });
  }
});
