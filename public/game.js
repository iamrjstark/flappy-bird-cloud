(() => {
  'use strict';

  /**
   * Storage & Leaderboard Adapter
   * Kept modular so a cloud backend (e.g. Firebase Firestore) can replace
   * LocalStorageAdapter later without changing game loop or UI logic.
   */
  const STORAGE_KEYS = {
    NICKNAME: 'pixelflap_nickname_v1',
    PERSONAL_BEST: 'pixelflap_personal_best_v1',
    LEADERBOARD: 'pixelflap_local_leaderboard_v1',
    MUTED: 'pixelflap_muted_v1',
  };

  class LocalStorageAdapter {
    getNickname() {
      return localStorage.getItem(STORAGE_KEYS.NICKNAME) || '';
    }

    setNickname(name) {
      localStorage.setItem(STORAGE_KEYS.NICKNAME, name);
    }

    getPersonalBest() {
      const val = parseInt(localStorage.getItem(STORAGE_KEYS.PERSONAL_BEST) || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    }

    setPersonalBest(score) {
      localStorage.setItem(STORAGE_KEYS.PERSONAL_BEST, String(score));
    }

    getMuted() {
      return localStorage.getItem(STORAGE_KEYS.MUTED) === 'true';
    }

    setMuted(muted) {
      localStorage.setItem(STORAGE_KEYS.MUTED, String(Boolean(muted)));
    }

    getLeaderboard() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.LEADERBOARD);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    submitScore({ nickname, score, medalId }) {
      const entries = this.getLeaderboard();
      entries.push({
        nickname,
        score,
        medalId,
        createdAt: Date.now(),
      });
      entries.sort((a, b) => b.score - a.score || a.createdAt - b.createdAt);
      const top = entries.slice(0, 10);
      localStorage.setItem(STORAGE_KEYS.LEADERBOARD, JSON.stringify(top));
      return top;
    }

    clearLeaderboard() {
      localStorage.removeItem(STORAGE_KEYS.LEADERBOARD);
      return [];
    }
  }

  const scoreService = new LocalStorageAdapter();

  /**
   * Retro 8-bit Web Audio Synthesizer (zero external assets)
   */
  class RetroAudio {
    constructor(initialMuted) {
      this.muted = initialMuted;
      this.ctx = null;
    }

    _ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = muted;
    }

    playFlap() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    playScore() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [987.77, 1318.51]; // B5 -> E6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const start = now + idx * 0.065;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.15);
      });
    }

    playMilestone() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + idx * 0.055;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.11, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.17);
      });
    }

    playCrash() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.28);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
    }
  }

  /**
   * Medals & Difficulty Configuration
   */
  const MEDALS = [
    { id: 'platinum', name: 'PLATINUM', icon: '💎', minScore: 50 },
    { id: 'gold', name: 'GOLD', icon: '🥇', minScore: 30 },
    { id: 'silver', name: 'SILVER', icon: '🥈', minScore: 15 },
    { id: 'bronze', name: 'BRONZE', icon: '🥉', minScore: 5 },
  ];

  function getMedalForScore(score) {
    return MEDALS.find((m) => score >= m.minScore) || { id: 'none', name: 'NONE', icon: '--', minScore: 0 };
  }

  function getDifficultyForScore(score) {
    const level = Math.min(8, 1 + Math.floor(score / 5));
    const speed = Math.min(310, 175 + score * 3.2); // px/sec
    const gap = Math.max(114, 158 - score * 0.9); // px
    const spawnInterval = Math.max(1.18, 1.72 - score * 0.012); // sec
    const oscillate = score >= 15;
    return { level, speed, gap, spawnInterval, oscillate };
  }

  /**
   * DOM Elements
   */
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const nicknameOverlay = document.getElementById('nicknameOverlay');
  const startOverlay = document.getElementById('startOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');

  const nicknameForm = document.getElementById('nicknameForm');
  const nicknameInput = document.getElementById('nicknameInput');
  const nicknameError = document.getElementById('nicknameError');
  const currentPlayerName = document.getElementById('currentPlayerName');
  const changeNickBtn = document.getElementById('changeNickBtn');
  const muteBtn = document.getElementById('muteBtn');

  const startBestScore = document.getElementById('startBestScore');
  const startDifficulty = document.getElementById('startDifficulty');
  const startPlayBtn = document.getElementById('startPlayBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartBtn = document.getElementById('restartBtn');

  const finalScoreEl = document.getElementById('finalScore');
  const finalBestScoreEl = document.getElementById('finalBestScore');
  const newBestTag = document.getElementById('newBestTag');
  const medalBadge = document.getElementById('medalBadge');
  const medalIcon = document.getElementById('medalIcon');
  const medalName = document.getElementById('medalName');

  const leaderboardBody = document.getElementById('leaderboardBody');
  const clearBoardBtn = document.getElementById('clearBoardBtn');

  /**
   * Game Constants & State
   */
  const WIDTH = canvas.width;   // 420
  const HEIGHT = canvas.height; // 600
  const GROUND_HEIGHT = 76;
  const PLAYABLE_HEIGHT = HEIGHT - GROUND_HEIGHT;

  const GRAVITY = 1380;      // px/s^2
  const FLAP_VELOCITY = -415; // px/s
  const MAX_FALL_SPEED = 560;
  const PIPE_WIDTH = 64;

  const STATES = {
    NICKNAME: 'nickname',
    START: 'start',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAMEOVER: 'gameover',
  };

  const audio = new RetroAudio(scoreService.getMuted());

  const state = {
    mode: STATES.NICKNAME,
    nickname: scoreService.getNickname(),
    personalBest: scoreService.getPersonalBest(),
    score: 0,
    lastMedalId: 'none',
    groundOffset: 0,
    cloudOffset: 0,
    cityOffset: 0,
    spawnTimer: 0,
    gameOverAt: 0,
    shakeTimer: 0,
    flashAlpha: 0,
    bannerText: '',
    bannerTimer: 0,
    bird: {
      x: 112,
      y: PLAYABLE_HEIGHT * 0.45,
      vy: 0,
      radius: 14,
      rotation: 0,
      wingPhase: 0,
    },
    pipes: [],
    particles: [],
  };

  /**
   * UI & Overlay Helpers
   */
  function syncMuteUI() {
    muteBtn.setAttribute('aria-pressed', String(audio.muted));
    muteBtn.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON';
  }

  function renderLeaderboard(entries) {
    if (!entries.length) {
      leaderboardBody.innerHTML =
        '<tr class="empty-row"><td colspan="4">No runs recorded yet. Fly to set a record!</td></tr>';
      return;
    }

    leaderboardBody.innerHTML = entries
      .map((entry, idx) => {
        const medal = getMedalForScore(entry.score);
        const isCurrent = entry.nickname === state.nickname;
        const safeName = escapeHtml(entry.nickname);
        return `
          <tr class="${isCurrent ? 'highlight-player' : ''}">
            <td>${idx + 1}</td>
            <td>${safeName}</td>
            <td>${medal.icon}</td>
            <td>${entry.score}</td>
          </tr>
        `;
      })
      .join('');
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setOverlay(mode) {
    state.mode = mode;
    nicknameOverlay.classList.toggle('hidden', mode !== STATES.NICKNAME);
    startOverlay.classList.toggle('hidden', mode !== STATES.START);
    pauseOverlay.classList.toggle('hidden', mode !== STATES.PAUSED);
    gameOverOverlay.classList.toggle('hidden', mode !== STATES.GAMEOVER);

    if (mode === STATES.NICKNAME) {
      nicknameInput.value = state.nickname || '';
      nicknameError.textContent = '';
      setTimeout(() => nicknameInput.focus(), 30);
    } else if (mode === STATES.START) {
      startBestScore.textContent = String(state.personalBest);
      startDifficulty.textContent = 'LVL 1';
    }
  }

  function resetWorld() {
    state.score = 0;
    state.lastMedalId = 'none';
    state.pipes = [];
    state.particles = [];
    state.spawnTimer = 0.25;
    state.shakeTimer = 0;
    state.flashAlpha = 0;
    state.bannerText = '';
    state.bannerTimer = 0;
    state.bird = {
      x: 112,
      y: PLAYABLE_HEIGHT * 0.45,
      vy: 0,
      radius: 14,
      rotation: 0,
      wingPhase: 0,
    };
  }

  function startRun() {
    resetWorld();
    setOverlay(STATES.PLAYING);
    flap();
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: 3 + Math.random() * 3,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
      });
    }
  }

  function flap() {
    if (state.mode !== STATES.PLAYING) return;
    state.bird.vy = FLAP_VELOCITY;
    state.bird.wingPhase = Math.PI;
    spawnParticles(state.bird.x - 10, state.bird.y + 4, '#fff7cc', 5);
    audio.playFlap();
  }

  function triggerGameOver() {
    if (state.mode === STATES.GAMEOVER) return;
    audio.playCrash();
    state.shakeTimer = 0.28;
    state.flashAlpha = 0.75;
    state.gameOverAt = performance.now();
    spawnParticles(state.bird.x, state.bird.y, '#ff5964', 16);

    const isNewBest = state.score > state.personalBest;
    if (isNewBest) {
      state.personalBest = state.score;
      scoreService.setPersonalBest(state.personalBest);
    }

    const medal = getMedalForScore(state.score);
    if (state.score > 0) {
      const updatedBoard = scoreService.submitScore({
        nickname: state.nickname,
        score: state.score,
        medalId: medal.id,
      });
      renderLeaderboard(updatedBoard);
    }

    finalScoreEl.textContent = String(state.score);
    finalBestScoreEl.textContent = String(state.personalBest);
    newBestTag.classList.toggle('hidden', !isNewBest);

    medalBadge.className = 'medal-badge';
    if (medal.id !== 'none') {
      medalBadge.classList.add(medal.id);
    }
    medalIcon.textContent = medal.icon;
    medalName.textContent = medal.name;

    setOverlay(STATES.GAMEOVER);
  }

  function spawnPipe(difficulty) {
    const minCenter = 88 + difficulty.gap / 2;
    const maxCenter = PLAYABLE_HEIGHT - 88 - difficulty.gap / 2;
    const centerY = minCenter + Math.random() * (maxCenter - minCenter);

    state.pipes.push({
      x: WIDTH + 12,
      baseCenterY: centerY,
      centerY,
      gap: difficulty.gap,
      passed: false,
      oscPhase: Math.random() * Math.PI * 2,
      oscAmp: difficulty.oscillate ? 18 + Math.random() * 14 : 0,
      oscSpeed: 1.8 + Math.random() * 0.7,
    });
  }

  /**
   * Physics & Update Loop
   */
  function update(dt) {
    const difficulty = getDifficultyForScore(state.score);

    // Ambient background scroll on start & playing
    if (state.mode === STATES.START || state.mode === STATES.PLAYING) {
      const scrollSpeed = state.mode === STATES.PLAYING ? difficulty.speed : 90;
      state.groundOffset = (state.groundOffset + scrollSpeed * dt) % 32;
      state.cloudOffset = (state.cloudOffset + scrollSpeed * 0.16 * dt) % WIDTH;
      state.cityOffset = (state.cityOffset + scrollSpeed * 0.32 * dt) % WIDTH;
    }

    if (state.mode === STATES.START) {
      state.bird.y = PLAYABLE_HEIGHT * 0.45 + Math.sin(performance.now() * 0.005) * 8;
      state.bird.wingPhase += dt * 10;
      return;
    }

    if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);
    if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 2.5);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);

    // Update particles even in game over for visual polish
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }

    if (state.mode !== STATES.PLAYING) return;

    // Bird physics
    state.bird.vy = Math.min(MAX_FALL_SPEED, state.bird.vy + GRAVITY * dt);
    state.bird.y += state.bird.vy * dt;
    state.bird.wingPhase += dt * (state.bird.vy < 0 ? 18 : 8);

    const targetRot = Math.max(-0.48, Math.min(1.25, state.bird.vy / 430));
    state.bird.rotation += (targetRot - state.bird.rotation) * Math.min(1, dt * 12);

    // Ceiling clamp
    if (state.bird.y - state.bird.radius < 0) {
      state.bird.y = state.bird.radius;
      state.bird.vy = 0;
    }

    // Ground collision
    if (state.bird.y + state.bird.radius >= PLAYABLE_HEIGHT) {
      state.bird.y = PLAYABLE_HEIGHT - state.bird.radius;
      triggerGameOver();
      return;
    }

    // Pipe spawning
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnPipe(difficulty);
      state.spawnTimer = difficulty.spawnInterval;
    }

    // Pipe movement & collision
    const birdR = state.bird.radius - 2; // Slightly forgiving hitbox
    for (let i = state.pipes.length - 1; i >= 0; i -= 1) {
      const pipe = state.pipes[i];
      pipe.x -= difficulty.speed * dt;

      if (pipe.oscAmp > 0) {
        pipe.oscPhase += pipe.oscSpeed * dt;
        pipe.centerY = pipe.baseCenterY + Math.sin(pipe.oscPhase) * pipe.oscAmp;
      }

      const topEdge = pipe.centerY - pipe.gap / 2;
      const bottomEdge = pipe.centerY + pipe.gap / 2;

      // Score check
      if (!pipe.passed && pipe.x + PIPE_WIDTH / 2 < state.bird.x) {
        pipe.passed = true;
        state.score += 1;
        const prevLevel = getDifficultyForScore(state.score - 1).level;
        const nextLevel = getDifficultyForScore(state.score).level;
        const medal = getMedalForScore(state.score);

        if (medal.id !== 'none' && medal.id !== state.lastMedalId) {
          state.lastMedalId = medal.id;
          state.bannerText = `${medal.icon} ${medal.name} MEDAL!`;
          state.bannerTimer = 1.6;
          audio.playMilestone();
        } else if (nextLevel > prevLevel) {
          state.bannerText = `SPEED UP! LVL ${nextLevel}`;
          state.bannerTimer = 1.3;
          audio.playScore();
        } else {
          audio.playScore();
        }
        spawnParticles(state.bird.x + 10, state.bird.y - 12, '#ffd166', 6);
      }

      // Collision check (circle vs AABB)
      const inPipeX =
        state.bird.x + birdR > pipe.x && state.bird.x - birdR < pipe.x + PIPE_WIDTH;
      if (inPipeX) {
        if (state.bird.y - birdR < topEdge || state.bird.y + birdR > bottomEdge) {
          triggerGameOver();
          return;
        }
      }

      if (pipe.x + PIPE_WIDTH < -20) {
        state.pipes.splice(i, 1);
      }
    }
  }

  /**
   * Retro Canvas Rendering
   */
  function drawSkyAndParallax() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
    skyGrad.addColorStop(0, '#19376d');
    skyGrad.addColorStop(0.55, '#3b7dd8');
    skyGrad.addColorStop(1, '#7bc8f6');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WIDTH, PLAYABLE_HEIGHT);

    // Pixel Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    const clouds = [
      { x: 60, y: 80, w: 68 },
      { x: 220, y: 130, w: 86 },
      { x: 360, y: 65, w: 58 },
    ];
    clouds.forEach((c) => {
      const cx = ((c.x - state.cloudOffset) % (WIDTH + 100) + (WIDTH + 100)) % (WIDTH + 100) - 80;
      ctx.fillRect(cx, c.y, c.w, 16);
      ctx.fillRect(cx + 12, c.y - 10, c.w - 24, 12);
    });

    // Distant Pixel Skyline
    const buildings = [36, 58, 42, 74, 48, 64, 38, 68, 52, 44];
    const bWidth = 42;
    ctx.fillStyle = '#264b82';
    for (let repeat = 0; repeat < 2; repeat += 1) {
      buildings.forEach((bh, idx) => {
        const bx = idx * bWidth - state.cityOffset + repeat * WIDTH;
        const by = PLAYABLE_HEIGHT - bh;
        ctx.fillRect(bx, by, bWidth - 2, bh);
        // Tiny lit windows
        ctx.fillStyle = '#ffd166';
        for (let wy = by + 8; wy < PLAYABLE_HEIGHT - 12; wy += 12) {
          ctx.fillRect(bx + 8, wy, 5, 6);
          ctx.fillRect(bx + 22, wy, 5, 6);
        }
        ctx.fillStyle = '#264b82';
      });
    }
  }

  function drawPipe(pipe) {
    const topH = pipe.centerY - pipe.gap / 2;
    const bottomY = pipe.centerY + pipe.gap / 2;
    const bottomH = PLAYABLE_HEIGHT - bottomY;

    const drawSegment = (x, y, w, h, capY) => {
      // Main pipe body
      ctx.fillStyle = '#2eb85c';
      ctx.fillRect(x, y, w, h);
      // Left highlight
      ctx.fillStyle = '#6be38c';
      ctx.fillRect(x + 6, y, 8, h);
      // Right shadow
      ctx.fillStyle = '#1b7a3c';
      ctx.fillRect(x + w - 12, y, 12, h);
      // Outline
      ctx.strokeStyle = '#0d2b18';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);

      // Pipe lip/cap
      const capX = x - 5;
      const capW = w + 10;
      const capH = 24;
      ctx.fillStyle = '#36cc68';
      ctx.fillRect(capX, capY, capW, capH);
      ctx.fillStyle = '#7bf0a0';
      ctx.fillRect(capX + 6, capY + 2, 10, capH - 4);
      ctx.fillStyle = '#1b7a3c';
      ctx.fillRect(capX + capW - 12, capY + 2, 10, capH - 4);
      ctx.strokeRect(capX, capY, capW, capH);
    };

    if (topH > 0) {
      drawSegment(pipe.x, 0, PIPE_WIDTH, topH, topH - 24);
    }
    if (bottomH > 0) {
      drawSegment(pipe.x, bottomY, PIPE_WIDTH, bottomH, bottomY);
    }
  }

  function drawGround() {
    // Grass strip
    ctx.fillStyle = '#52e078';
    ctx.fillRect(0, PLAYABLE_HEIGHT, WIDTH, 14);
    ctx.fillStyle = '#2d9e4d';
    for (let x = -state.groundOffset; x < WIDTH + 32; x += 32) {
      ctx.fillRect(x, PLAYABLE_HEIGHT, 16, 14);
    }

    // Dirt base
    ctx.fillStyle = '#c99b52';
    ctx.fillRect(0, PLAYABLE_HEIGHT + 14, WIDTH, GROUND_HEIGHT - 14);
    ctx.fillStyle = '#a87c38';
    for (let x = -state.groundOffset; x < WIDTH + 32; x += 32) {
      ctx.fillRect(x + 6, PLAYABLE_HEIGHT + 24, 10, 6);
      ctx.fillRect(x + 18, PLAYABLE_HEIGHT + 44, 12, 6);
    }

    ctx.fillStyle = '#0d2b18';
    ctx.fillRect(0, PLAYABLE_HEIGHT, WIDTH, 3);
  }

  function drawBird() {
    const { x, y, rotation, wingPhase } = state.bird;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    // Body
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#1a1408';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly highlight
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.ellipse(-2, 4, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wing
    const wingY = Math.sin(wingPhase) * 4;
    ctx.fillStyle = '#f4a261';
    ctx.beginPath();
    ctx.ellipse(-5, wingY, 8, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, -4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0b0e17';
    ctx.beginPath();
    ctx.arc(9, -4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#ff5964';
    ctx.beginPath();
    ctx.moveTo(14, -1);
    ctx.lineTo(24, 3);
    ctx.lineTo(14, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles() {
    state.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    if (state.mode === STATES.PLAYING || state.mode === STATES.PAUSED) {
      // Score
      ctx.font = 'bold 42px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(String(state.score), WIDTH / 2 + 3, 62 + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(state.score), WIDTH / 2, 62);

      // Level pill top-left
      const diff = getDifficultyForScore(state.score);
      ctx.font = 'bold 12px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(11, 14, 23, 0.65)';
      ctx.fillRect(10, 10, 74, 22);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`LVL ${diff.level}`, 20, 25);
    }

    if (state.bannerTimer > 0 && state.bannerText) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.bannerTimer * 1.5);
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0b0e17';
      ctx.fillRect(WIDTH / 2 - 110, 82, 220, 28);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.strokeRect(WIDTH / 2 - 110, 82, 220, 28);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(state.bannerText, WIDTH / 2, 101);
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (state.shakeTimer > 0) {
      const mag = state.shakeTimer * 24;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawSkyAndParallax();
    state.pipes.forEach(drawPipe);
    drawGround();
    drawBird();
    drawParticles();
    drawHUD();

    if (state.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${state.flashAlpha})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.restore();
  }

  /**
   * Main Animation Loop
   */
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /**
   * Event Listeners
   */
  nicknameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const cleaned = nicknameInput.value.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '');
    if (cleaned.length < 2) {
      nicknameError.textContent = 'Enter 2-12 letters or numbers.';
      nicknameInput.focus();
      return;
    }
    state.nickname = cleaned.slice(0, 12);
    scoreService.setNickname(state.nickname);
    currentPlayerName.textContent = state.nickname;
    renderLeaderboard(scoreService.getLeaderboard());
    resetWorld();
    setOverlay(STATES.START);
  });

  changeNickBtn.addEventListener('click', () => {
    setOverlay(STATES.NICKNAME);
  });

  muteBtn.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    scoreService.setMuted(audio.muted);
    syncMuteUI();
  });

  startPlayBtn.addEventListener('click', () => startRun());
  resumeBtn.addEventListener('click', () => setOverlay(STATES.PLAYING));
  restartBtn.addEventListener('click', () => startRun());

  clearBoardBtn.addEventListener('click', () => {
    const updated = scoreService.clearLeaderboard();
    renderLeaderboard(updated);
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state.mode === STATES.PLAYING) {
      flap();
    } else if (state.mode === STATES.START) {
      startRun();
    }
  });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
      return;
    }

    if (e.code === 'KeyM') {
      audio.setMuted(!audio.muted);
      scoreService.setMuted(audio.muted);
      syncMuteUI();
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.mode === STATES.PLAYING) {
        setOverlay(STATES.PAUSED);
      } else if (state.mode === STATES.PAUSED) {
        setOverlay(STATES.PLAYING);
      }
      return;
    }

    const isFlapKey = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
    if (isFlapKey) {
      e.preventDefault();
      if (state.mode === STATES.PLAYING) {
        flap();
      } else if (state.mode === STATES.START) {
        startRun();
      } else if (state.mode === STATES.GAMEOVER) {
        if (performance.now() - state.gameOverAt > 350) {
          startRun();
        }
      }
      return;
    }

    if (e.code === 'Enter' && state.mode === STATES.GAMEOVER) {
      if (performance.now() - state.gameOverAt > 350) {
        startRun();
      }
    }
  });

  /**
   * Initialization
   */
  syncMuteUI();
  renderLeaderboard(scoreService.getLeaderboard());
  if (state.nickname) {
    currentPlayerName.textContent = state.nickname;
    resetWorld();
    setOverlay(STATES.START);
  } else {
    currentPlayerName.textContent = '---';
    resetWorld();
    setOverlay(STATES.NICKNAME);
  }

  requestAnimationFrame(frame);
})();
