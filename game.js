// Flappy Bird clone — game.js (Visuals: Kartun Cerah, Bird Classic)
// Preserves: trail (feathers horizontal), green sparks, best score fix, blink, shake, death anim
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const overlay = document.getElementById('overlay');
  const startScreen = document.getElementById('start-screen');
  const gameoverScreen = document.getElementById('gameover-screen');
  const startBtn = document.getElementById('start-btn');
  const retryBtn = document.getElementById('retry-btn');
  const finalScoreEl = document.getElementById('final-score');
  const bestScoreEl = document.getElementById('best-score');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');

  const W = canvas.width;
  const H = canvas.height;

  const GRAVITY = 0.5;
  const FLAP_STRENGTH = -7.5;
  const PIPE_GAP = 150;
  const PIPE_WIDTH = 80;
  const PIPE_INTERVAL = 1400;
  const PIPE_MIN_Y = 80;
  const PIPE_MAX_Y = H - PIPE_GAP - 120;
  const SCROLL_SPEED = 2.8;

  let shakeTime = 0;
  let blinkUntil = 0;
  let deadAnim = false;

  let bird, pipes, lastPipeTime, score, bestScore, running, then;
  let audioCtx;
  let bgOffset = 0;

  // PARTICLES
  const trailParticles = [];
  const sparkParticles = [];

  class Particle {
    constructor(x, y, vx, vy, size, life, color, fade = true, shape = 'circle') {
      this.x = x; this.y = y;
      this.vx = vx; this.vy = vy;
      this.size = size;
      this.life = life;
      this.maxLife = life;
      this.color = color;
      this.fade = fade;
      this.shape = shape;
      this.rot = Math.random() * Math.PI * 2;
      this.vr = (Math.random() - 0.5) * 0.2;
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.vx *= 0.995;
      this.vy *= 0.995;
      this.vy += 0.04; // small gravity on particles
      this.rot += this.vr;
      this.life--;
    }
    draw(ctx) {
      ctx.save();
      const alpha = this.fade ? Math.max(0, this.life / this.maxLife) : 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.color;
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rot);
      if (this.shape === 'feather') {
        // elongated ellipse (feather)
        ctx.beginPath();
        ctx.ellipse(0, 0, this.size * 1.1, this.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        // thin highlight stripe
        ctx.globalAlpha = alpha * 0.6;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse( -this.size*0.12, 0, this.size*0.45, this.size*0.14, -0.3, 0, Math.PI*2);
        ctx.fill();
      } else if (this.shape === 'chip') {
        ctx.fillRect(-this.size/2, -this.size/2, this.size, this.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, this.size, 0, Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  // spawn feather-like horizontal particles (trail)
  function spawnTrailFeather() {
    // produce 2–3 feather particles per frame (configurable)
    const count = 2;
    for (let i=0;i<count;i++){
      const drift = (Math.random()*1.8 - 0.9); // horizontal drift
      const smallVert = (Math.random()*0.4 - 0.2); // slight vertical
      const sz = 5 + Math.random() * 6;
      trailParticles.push(new Particle(
        bird.x - 10 + (Math.random()-0.5)*6,
        bird.y + (Math.random()-0.5)*8,
        -1.2 + drift,
        smallVert,
        sz,
        28 + Math.floor(Math.random()*14),
        'rgba(255,255,255,0.95)',
        true,
        'feather'
      ));
    }
    // cap trail
    if (trailParticles.length > 200) trailParticles.splice(0, trailParticles.length - 200);
  }

  function spawnSparks(x,y) {
    // green debris (mix chips + dust)
    for (let i=0;i<18;i++){
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 3;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed - 1.2;
      sparkParticles.push(new Particle(x, y, vx, vy, 2 + Math.random()*2, 18 + Math.random()*22,
        `rgba(${60 + Math.floor(Math.random()*40)}, ${140 + Math.floor(Math.random()*80)}, ${40 + Math.floor(Math.random()*40)}, 1)`, true, 'circle'));
    }
    for (let i=0;i<6;i++){
      // chips
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random()*4;
      sparkParticles.push(new Particle(x, y, Math.cos(angle)*speed, Math.sin(angle)*speed - 1.5, 3 + Math.random()*4, 26 + Math.random()*30,
        `rgba(30,80,30,1)`, true, 'chip'));
    }
    // cap sparks
    if (sparkParticles.length > 300) sparkParticles.splice(0, sparkParticles.length - 300);
  }

  // Bird class (unchanged physics, improved draw for "Bird Classic")
  class Bird {
    constructor() {
      this.x = Math.round(W * 0.28);
      this.y = Math.round(H / 2);
      this.y0 = this.y;
      this.radius = 14;
      this.vy = 0;
      this.rotation = 0;
    }
    flap() {
      if (deadAnim) return;
      this.vy = FLAP_STRENGTH;
      playBeep(800, 0.04);
      // small trail burst
      for (let i=0;i<4;i++){
        trailParticles.push(new Particle(
          this.x - 8 + Math.random()*6,
          this.y + (Math.random()-0.5)*8,
          -2 - Math.random()*1,
          (Math.random()-0.5)*0.6,
          5 + Math.random()*4,
          22,
          'rgba(255,255,255,0.95)',
          true,
          'feather'
        ));
      }
    }
    update(dt, isRunning) {
      if (deadAnim) {
        this.vy += GRAVITY * 1.4;
        this.rotation += 0.08;
        this.y += this.vy;
        spawnTrailFeather();
        return;
      }
      if (!isRunning) {
        this.y = this.y0 + Math.sin(Date.now() / 350) * 6;
        this.rotation = 0;
        spawnTrailFeather();
        return;
      }
      // running
      spawnTrailFeather();
      this.vy += GRAVITY;
      this.y += this.vy;
      this.rotation = Math.max(-0.6, Math.min(0.9, this.vy * 0.03));
    }
    draw(ctx) {
      // blink
      if (Date.now() < blinkUntil) {
        if (Math.floor(Date.now() / 80) % 2 === 0) return;
      }

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);

      // classic bird body: yellow with darker shading and thin black outline
      // body
      const bodyGrad = ctx.createLinearGradient(-18, -12, 18, 12);
      bodyGrad.addColorStop(0, '#fff176'); // light
      bodyGrad.addColorStop(1, '#f6c846'); // warm
      ctx.fillStyle = bodyGrad;
      roundRect(ctx, -18, -12, 36, 24, 6, true, false);

      // outline
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#1b2b2b';
      roundRect(ctx, -18, -12, 36, 24, 6, false, true);

      // wing (white-ish)
      ctx.save();
      const wingRotation = Math.sin(Date.now() / 120) * 0.35;
      ctx.rotate(wingRotation + (this.vy / 40));
      // wing gradient
      const wg = ctx.createLinearGradient(-6, 6, 6, 12);
      wg.addColorStop(0, '#ffffff');
      wg.addColorStop(1, '#ffefc2');
      ctx.fillStyle = wg;
      roundRect(ctx, -6, 6, 12, 6, 3, true, false);
      // wing outline
      ctx.strokeStyle = '#1b2b2b';
      ctx.lineWidth = 1;
      roundRect(ctx, -6, 6, 12, 6, 3, false, true);
      ctx.restore();

      // eye (classic)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, -5, 4.4, 0, Math.PI*2);
      ctx.fill();
      ctx.fillStyle = '#083049';
      ctx.beginPath();
      ctx.arc(7, -5, 2.2, 0, Math.PI*2);
      ctx.fill();
      // small highlight
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(6.2, -6.2, 0.9, 0, Math.PI*2);
      ctx.fill();

      // beak (two-tone)
      ctx.fillStyle = '#ff8a65';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(26, -6);
      ctx.lineTo(26, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1b2b2b';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    }
  }

  // Pipe class with upgraded visuals (3D-ish shading & rim highlight)
  class Pipe {
    constructor(x, topHeight) {
      this.x = x;
      this.top = topHeight;
      this.width = PIPE_WIDTH;
      this.passed = false;
    }
    update(dt) { this.x -= SCROLL_SPEED; }
    draw(ctx) {
      const x = this.x, w = this.width;
      // top pipe
      // body gradient
      const gTop = ctx.createLinearGradient(x, 0, x + w, 0);
      gTop.addColorStop(0, '#3fb043');
      gTop.addColorStop(1, '#2e7d32');
      ctx.fillStyle = gTop;
      ctx.fillRect(x, 0, w, this.top);
      // rim highlight (top edge)
      ctx.fillStyle = '#6bd16f';
      ctx.fillRect(x - 4, this.top - 12, w + 8, 8);
      // inner shadow
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + w - 8, 0, 8, this.top);

      // bottom pipe
      const bottomY = this.top + PIPE_GAP;
      const gBot = ctx.createLinearGradient(x, bottomY, x + w, bottomY);
      gBot.addColorStop(0, '#3fb043');
      gBot.addColorStop(1, '#2e7d32');
      ctx.fillStyle = gBot;
      ctx.fillRect(x, bottomY, w, H - bottomY);
      // rim highlight (bottom edge)
      ctx.fillStyle = '#6bd16f';
      ctx.fillRect(x - 4, bottomY, w + 8, 8);
      // inner shadow
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + w - 8, bottomY, 8, H - bottomY);

      // subtle outline
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, 0, w, this.top);
      ctx.strokeRect(x, bottomY, w, H - bottomY);
    }
    collides(bird) {
      const bx = bird.x, by = bird.y, r = bird.radius;
      if (circleRectCollide(bx, by, r, this.x, 0, this.width, this.top)) return true;
      const bottomY = this.top + PIPE_GAP;
      return circleRectCollide(bx, by, r, this.x, bottomY, this.width, H - bottomY);
    }
  }

  // utils
  function roundRect(ctx, x, y, w, h, r, fill, stroke) {
    if (r === undefined) r = 5;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }
  function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx, dy = cy - ny;
    return dx*dx + dy*dy < r*r;
  }
  function randRange(a,b){ return Math.random()*(b-a)+a; }

  // audio
  function ensureAudio() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
  function playBeep(freq=440, dur=0.08) {
    try {
      ensureAudio();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination);
      o.frequency.value = freq;
      g.gain.value = 0.001;
      o.start();
      g.gain.exponentialRampToValueAtTime(0.18, audioCtx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.stop(audioCtx.currentTime + dur + 0.02);
    } catch(e){}
  }

  // lifecycle
  function init() {
    bird = new Bird();
    pipes = [];
    score = 0;
    lastPipeTime = performance.now() - 600;
    running = false;
    deadAnim = false;
    shakeTime = 0;
    blinkUntil = Date.now() + 1500;
    then = performance.now();

    bestScore = Number(localStorage.getItem('flappy_best') || 0);
    bestEl.textContent = bestScore;
    scoreEl.textContent = score;

    showStart();
    loop();
  }

  function startGame() {
    bird = new Bird();
    pipes = [];
    score = 0;
    lastPipeTime = performance.now();
    trailParticles.length = 0;
    sparkParticles.length = 0;
    running = true;
    deadAnim = false;
    shakeTime = 0;
    blinkUntil = Date.now() + 800;
    hideStart();
    playBeep(1000, 0.06);
  }

  function endGame() {
    if (deadAnim) return;
    running = false;
    deadAnim = true;
    shakeTime = 380;
    spawnSparks(bird.x + 6, bird.y);
    playBeep(120, 0.18);
    // give bird a knock
    bird.vy = -3;
    setTimeout(() => {
      const prev = Number(localStorage.getItem('flappy_best') || 0);
      if (score > prev) {
        bestScore = score;
        localStorage.setItem('flappy_best', String(bestScore));
      } else {
        bestScore = prev;
      }
      finalScoreEl.textContent = `Score: ${score}`;
      bestScoreEl.textContent = `Best: ${bestScore}`;
      bestEl.textContent = bestScore;
      scoreEl.textContent = score;
      showGameOver();
    }, 600);
  }

  function spawnPipe() {
    const topH = Math.floor(randRange(PIPE_MIN_Y, PIPE_MAX_Y));
    pipes.push(new Pipe(W + 10, topH));
  }

  // particles update
  function updateParticles() {
    for (let i = trailParticles.length - 1; i >= 0; i--) {
      const p = trailParticles[i];
      p.update();
      if (p.life <= 0) trailParticles.splice(i, 1);
    }
    for (let i = sparkParticles.length - 1; i >= 0; i--) {
      const p = sparkParticles[i];
      p.update();
      if (p.life <= 0) sparkParticles.splice(i, 1);
    }
  }

  // loop
  function loop(now) {
    requestAnimationFrame(loop);

    const current = now || performance.now();
    const dt = Math.min(60, current - then);
    then = current;

    bgOffset = (bgOffset - SCROLL_SPEED * 0.3) % W;

    if (running && !deadAnim && (current - lastPipeTime) > PIPE_INTERVAL) {
      lastPipeTime = current;
      spawnPipe();
    }

    bird.update(dt, running && !deadAnim);

    if (running && !deadAnim) {
      for (let p of pipes) p.update(dt);
      pipes = pipes.filter(p => p.x + p.width > -40);

      for (let p of pipes) {
        if (!p.passed && p.x + p.width < bird.x) {
          p.passed = true;
          score += 1;
          scoreEl.textContent = score;
          if (score > bestScore) {
            bestScore = score;
            bestEl.textContent = bestScore;
          }
          playBeep(700 + score * 10, 0.03);
        }
      }

      for (let p of pipes) {
        if (p.collides(bird)) {
          // spawn sparks immediately at collision point
          spawnSparks(bird.x, bird.y);
          endGame();
          break;
        }
      }

      if (bird.y - bird.radius < 0 || bird.y + bird.radius > H) {
        spawnSparks(bird.x, bird.y);
        endGame();
      }
    }

    updateParticles();
    draw();
  }

  // draw
  function draw() {
    if (shakeTime > 0) {
      shakeTime -= 16;
      const s = 8 * Math.random();
      ctx.save();
      ctx.translate(Math.random() * s - s / 2, Math.random() * s - s / 2);
    }

    // sky gradient background
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#9be7ff');
    g.addColorStop(0.6, '#7ec8f3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // improved multi-layer clouds
    drawClouds();

    // draw pipes first
    for (let p of pipes) p.draw(ctx);

    // ground
    ctx.fillStyle = '#6aa84f';
    ctx.fillRect(0, H - 60, W, 60);
    ctx.fillStyle = '#4c7a36';
    ctx.fillRect(0, H - 60, W, 6);

    // particles: trail behind bird (draw under bird)
    for (let p of trailParticles) p.draw(ctx);

    // bird on top
    bird.draw(ctx);

    // sparks (above bird)
    for (let p of sparkParticles) p.draw(ctx);

    // HUD score
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(W/2 - 36, 14, 72, 34);
    ctx.fillStyle = '#083049';
    ctx.font = '700 20px Inter, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(score, W/2, 36);

    if (shakeTime > 0) ctx.restore();
  }

  // improved cloud drawing (multi-layer soft clouds)
  function drawClouds() {
    ctx.save();
    const cloudX = bgOffset;
    // distant soft blobs
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < 6; i++) {
      const x = (cloudX * 0.6 + i * 300) % (W + 300) - 150;
      const y = 50 + (i % 2) * 14;
      drawSoftCloud(ctx, x, y, 0.9 + (i%3)*0.08);
    }
    // nearer brighter clouds
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) {
      const x = (cloudX * 1.1 + i * 260) % (W + 260) - 130;
      const y = 40 + (i % 2) * 22;
      drawSoftCloud(ctx, x, y, 1 + (i%2)*0.12);
    }
    ctx.restore();
  }
  function drawSoftCloud(ctx, x, y, s = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, 36 * s, 20 * s, 0, 0, Math.PI*2);
    ctx.ellipse(x + 28*s, y - 8*s, 30*s, 16*s, 0, 0, Math.PI*2);
    ctx.ellipse(x + 56*s, y, 32*s, 18*s, 0, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    // soft inner shadow
    ctx.fillStyle = 'rgba(200,230,255,0.08)';
    ctx.beginPath();
    ctx.ellipse(x+12*s, y+4*s, 40*s, 18*s, 0, 0, Math.PI*2);
    ctx.fill();
  }

  // input
  function onFlap() {
    if (!audioCtx) {
      try { ensureAudio(); audioCtx.resume && audioCtx.resume(); } catch (e) {}
    }
    if (!running) startGame();
    bird.flap();
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      onFlap();
    }
  });

  canvas.addEventListener('mousedown', (e) => onFlap(e));
  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); onFlap(e); }, { passive: false });

  startBtn.addEventListener('click', startGame);
  retryBtn && retryBtn.addEventListener('click', () => { hideGameOver(); startGame(); });

  function showStart() {
    startScreen.classList.remove('hidden');
    gameoverScreen.classList.add('hidden');
    overlay.style.pointerEvents = 'auto';
  }
  function hideStart() {
    startScreen.classList.add('hidden');
    overlay.style.pointerEvents = 'none';
  }
  function showGameOver() {
    gameoverScreen.classList.remove('hidden');
    overlay.style.pointerEvents = 'auto';
  }
  function hideGameOver() {
    gameoverScreen.classList.add('hidden');
    overlay.style.pointerEvents = 'none';
  }

  window.addEventListener('load', init);
})();
