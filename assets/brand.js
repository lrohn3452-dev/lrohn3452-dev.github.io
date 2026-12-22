// Lightweight animated SAEMA-I brand visual (zero external 3D CDN dependency, reduced-motion safe)
(function initSaemaBrandCanvas() {
  const canvases = document.querySelectorAll('canvas[data-brand-bolt]');
  if (!canvases.length) return;
  const boltImg = new Image();
  boltImg.src = 'img/bolt.png';
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  canvases.forEach((canvas) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let angle = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(220, rect.width || 280);
      const h = Math.max(180, rect.height || 220);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    let size = resize();
    window.addEventListener('resize', () => { size = resize(); });

    function drawFrame() {
      const { w, h } = size;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Soft ground shadow
      const pulse = 1 + Math.sin(angle * 2) * 0.06;
      const gradShadow = ctx.createRadialGradient(cx, cy + 68, 4, cx, cy + 68, 48 * pulse);
      gradShadow.addColorStop(0, 'rgba(194, 94, 30, 0.24)');
      gradShadow.addColorStop(1, 'rgba(194, 94, 30, 0)');
      ctx.fillStyle = gradShadow;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 68, 48 * pulse, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting spark ring
      ctx.save();
      ctx.translate(cx, cy - 4);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(224, 123, 57, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 30, 0, angle, angle + Math.PI * 1.35);
      ctx.stroke();

      const sx = Math.cos(angle + Math.PI * 1.35) * 74;
      const sy = Math.sin(angle + Math.PI * 1.35) * 30;
      ctx.fillStyle = 'rgba(224, 123, 57, 0.24)';
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e07b39';
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Floating lightning bolt
      const bob = reduced ? 0 : Math.sin(angle * 1.6) * 6;
      ctx.save();
      ctx.translate(cx, cy - 4 + bob);

      // SAEMA-I 번개 아이콘 (img/bolt.png)
      ctx.shadowColor = 'rgba(196, 91, 28, 0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      if (boltImg.complete && boltImg.naturalWidth) {
        const bs = 150;
        ctx.drawImage(boltImg, -bs / 2, -bs / 2, bs, bs);
      }
      ctx.shadowColor = 'transparent';
      ctx.restore();

      if (!reduced) {
        angle += 0.02;
        requestAnimationFrame(drawFrame);
      }
    }

    if (boltImg.complete) drawFrame(); else { boltImg.addEventListener('load', () => { if (reduced) drawFrame(); }); drawFrame(); }
  });
})();
