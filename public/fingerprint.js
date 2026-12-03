/* A deterministic, decorative rendering of a public key. The cryptographic
   digest used to reproduce the audit lives in the receipt. */
let currentKey = '';
let currentLabel = '';
let observer;

function paint() {
  const canvas = document.getElementById('fingerprint');
  const width = Math.round(canvas.clientWidth);
  const height = Math.round(canvas.clientHeight);
  if (!width || !height) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // The key controls the orientation and ripple harmonics of the contour.
  let seed = 2166136261;
  for (const byte of new TextEncoder().encode(currentKey)) seed = Math.imul(seed ^ byte, 16777619) >>> 0;
  const angle = 0.22 + ((seed >>> 6) % 70) / 270;
  const phase = ((seed >>> 14) % 640) / 100;
  const ripple = 3 + (seed % 3);
  const centerX = width * .58;
  const centerY = height * .44;
  const span = Math.min(width * .325, height * .79);
  ctx.strokeStyle = 'rgba(147,196,171,.11)';
  ctx.lineWidth = .55;
  for (let x = 15; x < width; x += 25) {
    for (let y = 16; y < height; y += 25) {
      ctx.fillStyle = 'rgba(166,211,189,.22)';
      ctx.fillRect(x,y,1,1);
    }
  }
  const shade = ctx.createRadialGradient(centerX, centerY, 2, centerX, centerY, span * 1.6);
  shade.addColorStop(0, 'rgba(82,154,119,.19)');
  shade.addColorStop(1, 'rgba(16,26,34,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,width,height);

  function point(ray, level) {
    const radius = (0.18 + 1.03 * level) *
      (1 + .135 * Math.sin(ripple * ray + phase + 1.95 * level) +
        .07 * Math.cos(2 * ray - phase - 2.8 * level) + .032 * Math.sin(7 * ray + .6 * phase));
    let x = Math.cos(ray) * radius;
    const y = Math.sin(ray) * radius;
    x += .18 * Math.sin(2.6 * level + phase);
    return [centerX + span * (x * Math.cos(angle) - y * .50 * Math.sin(angle)) * 1.18,
      centerY + span * (.47 * (x * Math.sin(angle) + y * .78 * Math.cos(angle)) + .61 * level - .26)];
  }
  for (let band = 0; band < 34; band++) {
    const level = band / 33;
    ctx.beginPath();
    for (let step=0; step<=220; step++) {
      const [x,y] = point(Math.PI * 2 * step / 220, level);
      if (!step) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    const alpha = band % 6 === 0 ? .9 : .30 + .35 * Math.sin(Math.PI * level);
    ctx.strokeStyle = 'rgba(' + (99+Math.round(58*level)) + ',224,' + (161+Math.round(27*level)) + ',' + alpha + ')';
    ctx.lineWidth = band % 6 === 0 ? 1.15 : .76;
    ctx.stroke();
  }
  const railX = width * .93, railTop=height*.19, railBottom=height*.77;
  ctx.strokeStyle = 'rgba(173,217,193,.37)';
  ctx.lineWidth = .65;
  ctx.beginPath();
  ctx.moveTo(railX,railTop); ctx.lineTo(railX,railBottom);
  for(let tick=0; tick<=16; tick++) {
    const y=railTop+(railBottom-railTop)*tick/16;
    ctx.moveTo(railX,y);ctx.lineTo(railX+(tick%4?3:7),y);
  }
  ctx.stroke();
  const axisX = width * .15;
  ctx.strokeStyle = 'rgba(173,217,193,.45)';
  ctx.beginPath();ctx.moveTo(axisX-4,height*.5);ctx.lineTo(axisX+4,height*.5);
  ctx.moveTo(axisX,height*.5-4);ctx.lineTo(axisX,height*.5+4);ctx.stroke();
  document.getElementById('fingerprint-label').textContent = currentLabel;
}
export function drawFingerprint(key, label) {
  currentKey = key;
  currentLabel = label;
  paint();
  if (!observer && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(paint);
    observer.observe(document.getElementById('fingerprint'));
  }
}
