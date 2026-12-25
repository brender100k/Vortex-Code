chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'media_toggle') {
    const media = document.querySelector('video, audio');
    if (media) {
      if (media.paused) media.play().catch(() => {});
      else media.pause();
      sendResponse?.({ ok: true, playing: !media.paused });
      return true;
    }
    const spBtn = document.querySelector('[data-testid="control-button-playpause"]');
    if (spBtn instanceof HTMLElement) {
      spBtn.click();
      sendResponse?.({ ok: true });
      return true;
    }
    sendResponse?.({ ok: false });
    return true;
  }
  if (msg.type === 'scroll') {
    window.scrollBy({
      top: msg.direction === 'up' ? -560 : 560,
      behavior: 'smooth',
    });
    sendResponse?.({ ok: true });
    return true;
  }
});
