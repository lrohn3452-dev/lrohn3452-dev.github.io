// SAEMA-I 브랜드 그림: 번개 아이콘(img/bolt.png)을 CSS 애니메이션으로 띄움
// 캔버스를 매 프레임 다시 그리지 않아 가볍고, 화면 밖이거나 탭이 숨겨지면 멈춤
(function initSaemaBrandArt() {
  const ART = '<span class="hero-glow" aria-hidden="true"></span>'
    + '<span class="hero-orbit" aria-hidden="true"><span class="hero-orbit-spin"><span class="hero-spark"></span></span></span>'
    + '<img class="hero-bolt" src="img/bolt.png" alt="" width="240" height="240" decoding="async">'
    + '<span class="hero-floor" aria-hidden="true"></span>';

  document.querySelectorAll('canvas[data-brand-bolt]').forEach((canvas) => {
    const art = document.createElement('div');
    art.className = 'hero-art';
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', canvas.getAttribute('aria-label') || 'SAEMA-I');
    art.innerHTML = ART;
    canvas.replaceWith(art);
  });

  const arts = document.querySelectorAll('.hero-art');
  if (!arts.length) return;
  let hidden = document.hidden;
  const seen = new Map();
  const sync = () => arts.forEach((a) => a.classList.toggle('paused', hidden || seen.get(a) === false));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target, e.isIntersecting));
      sync();
    });
    arts.forEach((a) => io.observe(a));
  }
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; sync(); });
})();
