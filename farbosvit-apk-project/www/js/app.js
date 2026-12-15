/* =========================================================
   ФарбоСвіт — Interactive Kids 3D Coloring Book Engine
   Works 100% offline (file://), Netlify, PWA & APK Wrappers
========================================================= */
(() => {
  'use strict';

  // --- Rich kid-friendly palette (36 vibrant + pastel + skin + neutral shades) ---
  const PALETTE = [
    // Reds & Pinks
    '#ff3b5c', '#ff6b81', '#ff9eb5', '#d90429',
    // Oranges & Yellows
    '#ff7b00', '#ffa62b', '#ffd60a', '#fff07c',
    // Greens
    '#2ec46b', '#52e07c', '#a7f060', '#1b8a5a',
    // Cyans & Blues
    '#00c2ff', '#3da9fc', '#66d9ff', '#2563eb',
    // Indigos & Purples
    '#5e60ce', '#8e6bff', '#c77dff', '#ff5cc8',
    // Skin tones & Warm earth
    '#ffe0c2', '#f7c59f', '#e0a070', '#b56e43',
    // Browns & Greys & Monochrome
    '#7f4f24', '#582f0e', '#a4b0be', '#57606f',
    '#2f3542', '#111111', '#ffffff', '#b8f2e6',
    // Extra playful accents
    '#ff9f1c', '#cbf3f0', '#e0aaff', '#ffccd5'
  ];

  const STICKERS = ['⭐', '❤️', '🌈', '👑', '🔥', '🐱', '🦋', '🌸', '⚡', '💎', '🎈', '🚀'];

  // --- App State ---
  const state = {
    gallery: [...(window.FARBOSVIT_GALLERY || [])],
    currentId: null,
    progressMap: {}, // id -> dataURL of colorCanvas
    activeCategory: 'all',

    tool: 'fill',
    color: '#ff3b5c',
    brushSize: 18,
    sticker: '⭐',
    contourLock: true,
    soundEnabled: true,
    recentColors: ['#ff3b5c', '#ffd60a', '#3da9fc', '#2ec46b', '#8e6bff'],

    // Canvas & Geometry
    canvasW: 600,
    canvasH: 800,
    barrierMask: null, // Uint8Array(w*h), 1 = dark lineart pixel

    // Viewport transform (Zoom & Pan)
    zoom: 1,
    minZoom: 0.45,
    maxZoom: 5,
    panX: 0,
    panY: 0,

    // Drawing flags
    isDrawing: false,
    lastPt: null,
    rainbowHue: 0,

    // Multi-touch pinch/pan tracking
    pointers: new Map(),
    isPinching: false,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchStartCenter: null,
    pinchStartPan: { x: 0, y: 0 },
    isPanning: false,
    panStartPt: null,
    panOrigin: { x: 0, y: 0 },

    // History (Undo / Redo)
    undoStack: [],
    redoStack: [],
    maxHistory: 25,

    // Photo converter source image
    uploadedPhotoImg: null,
    sketchStyle: 'comic'
  };

  // --- DOM Elements ---
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const colorCanvas = $('#colorCanvas');
  const lineCanvas = $('#lineCanvas');
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const lineCtx = lineCanvas.getContext('2d', { willReadFrequently: true });

  const canvasViewport = $('#canvasViewport');
  const canvasStack = $('#canvasStack');
  const currentTitleEl = $('#currentTitle');
  const btnUndo = $('#btnUndo');
  const btnRedo = $('#btnRedo');
  const btnSound = $('#btnSound');
  const toastEl = $('#toast');

  const sizePreviewDot = $('#sizePreviewDot');
  const mobileSizeDot = $('#mobileSizeDot');
  const brushSizeSlider = $('#brushSizeSlider');
  const mobileBrushSize = $('#mobileBrushSize');
  const sizeValueLabel = $('#sizeValueLabel');
  const mobileSizeVal = $('#mobileSizeVal');
  const customColorInput = $('#customColorInput');

  const chkContourLock = $('#chkContourLock');
  const mobileContourLock = $('#mobileContourLock');

  // --- Gentle Kid-Friendly Audio Synth (Web Audio API) ---
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSound(type) {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'chime') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'fanfare') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.setValueAtTime(freq, now + i * 0.08);
        g.gain.setValueAtTime(0.13, now + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
        o.start(now + i * 0.08);
        o.stop(now + i * 0.08 + 0.26);
      });
    }
  }

  // --- Toast Helper ---
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2100);
  }

  // --- Build Palette, Stickers & Mobile Dock ---
  function initUIControls() {
    // Desktop palette
    const paletteGrid = $('#paletteGrid');
    paletteGrid.innerHTML = '';
    PALETTE.forEach((hex) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (hex === state.color ? ' active' : '');
      b.style.backgroundColor = hex;
      b.dataset.color = hex;
      b.title = hex;
      b.addEventListener('click', () => selectColor(hex));
      paletteGrid.appendChild(b);
    });

    // Mobile color strip (custom wheel first + palette)
    const mobileStrip = $('#mobileColorStrip');
    mobileStrip.innerHTML = '';
    const customLbl = document.createElement('label');
    customLbl.className = 'custom-color-btn';
    customLbl.style.flexShrink = '0';
    customLbl.innerHTML = '<input type="color" id="mobileCustomColor" value="' + state.color + '" /><span class="custom-wheel">🎨</span>';
    customLbl.querySelector('input').addEventListener('input', (e) => selectColor(e.target.value, false));
    mobileStrip.appendChild(customLbl);

    PALETTE.forEach((hex) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (hex === state.color ? ' active' : '');
      b.style.backgroundColor = hex;
      b.dataset.color = hex;
      b.addEventListener('click', () => selectColor(hex));
      mobileStrip.appendChild(b);
    });

    // Clone tool buttons into mobile strip
    const mobileToolStrip = $('#mobileToolStrip');
    mobileToolStrip.innerHTML = '';
    $$('#toolsGrid .tool-btn').forEach((btn) => {
      const clone = btn.cloneNode(true);
      clone.addEventListener('click', () => selectTool(clone.dataset.tool));
      mobileToolStrip.appendChild(clone);
      btn.addEventListener('click', () => selectTool(btn.dataset.tool));
    });

    // Stickers desktop & mobile
    const stickerGrid = $('#stickerGrid');
    const mobileStickerStrip = $('#mobileStickerStrip');
    stickerGrid.innerHTML = '';
    mobileStickerStrip.innerHTML = '';
    STICKERS.forEach((emo) => {
      [stickerGrid, mobileStickerStrip].forEach((container) => {
        const s = document.createElement('button');
        s.className = 'sticker-item' + (emo === state.sticker ? ' active' : '');
        s.textContent = emo;
        s.dataset.sticker = emo;
        s.addEventListener('click', () => {
          state.sticker = emo;
          $$('.sticker-item').forEach((el) => el.classList.toggle('active', el.dataset.sticker === emo));
          playSound('click');
        });
        container.appendChild(s);
      });
    });

    renderRecentColors();
    updateBrushPreview();
  }

  function renderRecentColors() {
    const wrap = $('#recentColors');
    wrap.innerHTML = '';
    state.recentColors.forEach((hex) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (hex.toLowerCase() === state.color.toLowerCase() ? ' active' : '');
      b.style.backgroundColor = hex;
      b.addEventListener('click', () => selectColor(hex));
      wrap.appendChild(b);
    });
  }

  function selectColor(hex, sound = true) {
    state.color = hex;
    customColorInput.value = hex;
    const mc = $('#mobileCustomColor');
    if (mc) mc.value = hex;

    // Update recent colors
    state.recentColors = [hex, ...state.recentColors.filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 6);
    renderRecentColors();

    $$('.swatch[data-color]').forEach((el) => {
      el.classList.toggle('active', el.dataset.color.toLowerCase() === hex.toLowerCase());
    });

    // If user picks a color while on eraser/pan, switch to fill or brush smoothly
    if (state.tool === 'eraser' || state.tool === 'pan' || state.tool === 'eyedropper') {
      selectTool('brush', false);
    }
    updateBrushPreview();
    if (sound) playSound('click');
  }

  function selectTool(tool, sound = true) {
    state.tool = tool;
    $$('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    $('#stickerTray').classList.toggle('hidden', tool !== 'sticker');
    $('#mobileStickerStrip').classList.toggle('hidden', tool !== 'sticker');
    canvasViewport.classList.toggle('mode-pan', tool === 'pan');
    if (sound) playSound('click');
  }

  function updateBrushPreview() {
    const px = Math.max(6, Math.min(34, Math.round(state.brushSize * 0.5 + 4)));
    [sizePreviewDot, mobileSizeDot].forEach((dot) => {
      dot.style.width = px + 'px';
      dot.style.height = px + 'px';
      dot.style.background = state.tool === 'rainbow'
        ? 'conic-gradient(#ff3b5c, #ffd60a, #2ec46b, #00c2ff, #8e6bff, #ff3b5c)'
        : state.color;
    });
    sizeValueLabel.textContent = state.brushSize + ' px';
    mobileSizeVal.textContent = state.brushSize;
    brushSizeSlider.value = state.brushSize;
    mobileBrushSize.value = state.brushSize;
  }

  function setContourLock(val) {
    state.contourLock = val;
    chkContourLock.checked = val;
    mobileContourLock.checked = val;
    lineCanvas.style.opacity = val ? '1' : '0.28';
    showToast(val ? '🛡️ Захист контурів увімкнено' : '✏️ Вільне малювання поверх ліній');
  }

  // --- Load Coloring Page onto Dual Canvases ---
  function loadPicture(item) {
    // Save current picture progress first
    if (state.currentId) {
      saveCurrentProgress();
    }

    const img = new Image();
    img.onload = () => {
      // Scale smoothly to high-res working canvas (max 960px)
      const maxDim = 960;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (Math.max(w, h) > maxDim) {
        const ratio = maxDim / Math.max(w, h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      state.canvasW = w;
      state.canvasH = h;
      colorCanvas.width = w;
      colorCanvas.height = h;
      lineCanvas.width = w;
      lineCanvas.height = h;

      // Extract crisp black lineart onto lineCanvas + barrierMask
      const temp = document.createElement('canvas');
      temp.width = w;
      temp.height = h;
      const tctx = temp.getContext('2d');
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, w, h);
      tctx.drawImage(img, 0, 0, w, h);

      const srcData = tctx.getImageData(0, 0, w, h);
      const sd = srcData.data;
      const lineImg = lineCtx.createImageData(w, h);
      const ld = lineImg.data;
      const mask = new Uint8Array(w * h);

      for (let i = 0, p = 0; i < sd.length; i += 4, p++) {
        // Luminance
        const lum = 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2];
        // Clean paper threshold: bright pixels become transparent on overlay
        if (lum < 215) {
          // Smooth dark alpha so edges look super crisp (anti-aliased)
          const alpha = Math.min(255, Math.round((225 - lum) * 1.45));
          ld[i] = 20;
          ld[i + 1] = 24;
          ld[i + 2] = 32;
          ld[i + 3] = alpha;
          if (lum < 175) {
            mask[p] = 1;
          }
        } else {
          ld[i + 3] = 0;
        }
      }

      state.barrierMask = mask;
      lineCtx.putImageData(lineImg, 0, 0);

      // Prepare colorCanvas (restore saved progress or pure white paper)
      colorCtx.fillStyle = '#ffffff';
      colorCtx.fillRect(0, 0, w, h);

      state.currentId = item.id;
      currentTitleEl.textContent = item.title;
      state.undoStack = [];
      state.redoStack = [];

      const saved = state.progressMap[item.id];
      if (saved) {
        const pImg = new Image();
        pImg.onload = () => {
          colorCtx.drawImage(pImg, 0, 0, w, h);
          pushHistory();
        };
        pImg.src = saved;
      } else {
        pushHistory();
      }

      fitCanvasToViewport();
      renderGallery();
    };
    img.src = item.dataUrl;
  }

  function saveCurrentProgress() {
    if (!state.currentId) return;
    try {
      state.progressMap[state.currentId] = colorCanvas.toDataURL('image/png');
    } catch (e) {
      // ignore if memory limited
    }
  }

  // --- Viewport Fit, Zoom & Pan ---
  function fitCanvasToViewport() {
    const vpW = canvasViewport.clientWidth - 28;
    const vpH = canvasViewport.clientHeight - 54;
    if (vpW <= 0 || vpH <= 0) return;

    const aspect = state.canvasW / state.canvasH;
    let dispW = vpW;
    let dispH = dispW / aspect;
    if (dispH > vpH) {
      dispH = vpH;
      dispW = dispH * aspect;
    }

    canvasStack.style.width = Math.round(dispW) + 'px';
    canvasStack.style.height = Math.round(dispH) + 'px';
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    applyTransform();
  }

  function applyTransform() {
    canvasStack.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
    $('#btnZoomReset').textContent = Math.round(state.zoom * 100) + '%';
  }

  function setZoom(newZoom) {
    state.zoom = Math.max(state.minZoom, Math.min(state.maxZoom, newZoom));
    if (state.zoom <= 1.01 && Math.abs(state.panX) < 10 && Math.abs(state.panY) < 10) {
      state.panX = 0;
      state.panY = 0;
    }
    applyTransform();
  }

  function getCanvasPoint(clientX, clientY) {
    const rect = colorCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * state.canvasW;
    const y = ((clientY - rect.top) / rect.height) * state.canvasH;
    return { x, y };
  }

  // --- Undo / Redo History ---
  function pushHistory() {
    try {
      const snap = colorCtx.getImageData(0, 0, state.canvasW, state.canvasH);
      state.undoStack.push(snap);
      if (state.undoStack.length > state.maxHistory) {
        state.undoStack.shift();
      }
      state.redoStack = [];
      updateHistoryButtons();
    } catch (e) {}
  }

  function undo() {
    if (state.undoStack.length <= 1) return;
    const current = state.undoStack.pop();
    state.redoStack.push(current);
    const prev = state.undoStack[state.undoStack.length - 1];
    colorCtx.putImageData(prev, 0, 0);
    updateHistoryButtons();
    playSound('click');
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    const next = state.redoStack.pop();
    state.undoStack.push(next);
    colorCtx.putImageData(next, 0, 0);
    updateHistoryButtons();
    playSound('click');
  }

  function updateHistoryButtons() {
    btnUndo.disabled = state.undoStack.length <= 1;
    btnRedo.disabled = state.redoStack.length === 0;
  }

  // --- Color Utilities ---
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // --- SMART ANTI-HALO SCANLINE FLOOD FILL ---
  function smartFloodFill(startX, startY, fillHex) {
    const x0 = Math.floor(startX);
    const y0 = Math.floor(startY);
    const w = state.canvasW;
    const h = state.canvasH;
    if (x0 < 0 || x0 >= w || y0 < 0 || y0 >= h) return false;

    const mask = state.barrierMask;
    // If user tapped directly on a black outline, ignore gently
    if (state.contourLock && mask && mask[y0 * w + x0] === 1) {
      return false;
    }

    const imgData = colorCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const [fr, fg, fb] = hexToRgb(fillHex);

    const startIdx = (y0 * w + x0) * 4;
    const sr = data[startIdx];
    const sg = data[startIdx + 1];
    const sb = data[startIdx + 2];

    // Already virtually the same color?
    if (Math.abs(sr - fr) <= 4 && Math.abs(sg - fg) <= 4 && Math.abs(sb - fb) <= 4) {
      return false;
    }

    const tol = 46;
    const visited = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let sp = 0;

    function matches(pos) {
      if (visited[pos]) return false;
      if (state.contourLock && mask && mask[pos] === 1) return false;
      const idx = pos * 4;
      return (
        Math.abs(data[idx] - sr) <= tol &&
        Math.abs(data[idx + 1] - sg) <= tol &&
        Math.abs(data[idx + 2] - sb) <= tol
      );
    }

    stack[sp++] = y0 * w + x0;
    visited[y0 * w + x0] = 1;

    // Fast iterative BFS/DFS flood fill
    while (sp > 0) {
      const pos = stack[--sp];
      const px = pos % w;
      const py = (pos - px) / w;
      const idx = pos * 4;

      data[idx] = fr;
      data[idx + 1] = fg;
      data[idx + 2] = fb;
      data[idx + 3] = 255;

      // 4-neighbors
      if (px > 0) {
        const n = pos - 1;
        if (matches(n)) { visited[n] = 1; stack[sp++] = n; }
      }
      if (px < w - 1) {
        const n = pos + 1;
        if (matches(n)) { visited[n] = 1; stack[sp++] = n; }
      }
      if (py > 0) {
        const n = pos - w;
        if (matches(n)) { visited[n] = 1; stack[sp++] = n; }
      }
      if (py < h - 1) {
        const n = pos + w;
        if (matches(n)) { visited[n] = 1; stack[sp++] = n; }
      }
    }

    // 1-pixel bleed under dark contour lines to eliminate white anti-aliasing halos!
    if (state.contourLock && mask) {
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const p = row + x;
          if (!visited[p] && mask[p] === 1) {
            if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
              const idx = p * 4;
              data[idx] = fr;
              data[idx + 1] = fg;
              data[idx + 2] = fb;
              data[idx + 3] = 255;
            }
          }
        }
      }
    }

    colorCtx.putImageData(imgData, 0, 0);
    return true;
  }

  // --- Drawing Strokes ---
  function drawStrokeSegment(p1, p2) {
    const tool = state.tool;
    const size = state.brushSize;

    colorCtx.save();
    colorCtx.lineCap = 'round';
    colorCtx.lineJoin = 'round';

    if (tool === 'brush') {
      colorCtx.strokeStyle = state.color;
      colorCtx.lineWidth = size;
      colorCtx.beginPath();
      colorCtx.moveTo(p1.x, p1.y);
      colorCtx.lineTo(p2.x, p2.y);
      colorCtx.stroke();
    } else if (tool === 'eraser') {
      colorCtx.strokeStyle = '#ffffff';
      colorCtx.lineWidth = size * 1.25;
      colorCtx.beginPath();
      colorCtx.moveTo(p1.x, p1.y);
      colorCtx.lineTo(p2.x, p2.y);
      colorCtx.stroke();
    } else if (tool === 'marker') {
      colorCtx.globalAlpha = 0.35;
      colorCtx.strokeStyle = state.color;
      colorCtx.lineWidth = size * 1.35;
      colorCtx.beginPath();
      colorCtx.moveTo(p1.x, p1.y);
      colorCtx.lineTo(p2.x, p2.y);
      colorCtx.stroke();
    } else if (tool === 'crayon') {
      const [r, g, b] = hexToRgb(state.color);
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const steps = Math.max(1, Math.ceil(dist / 2));
      const rad = size * 0.55;
      colorCtx.fillStyle = `rgba(${r},${g},${b},0.65)`;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = p1.x + (p2.x - p1.x) * t;
        const cy = p1.y + (p2.y - p1.y) * t;
        const grains = Math.max(8, Math.round(size * 0.85));
        for (let k = 0; k < grains; k++) {
          const ang = Math.random() * Math.PI * 2;
          const rr = Math.sqrt(Math.random()) * rad;
          const gx = cx + Math.cos(ang) * rr;
          const gy = cy + Math.sin(ang) * rr;
          colorCtx.fillRect(gx, gy, 2.2, 2.2);
        }
      }
    } else if (tool === 'rainbow') {
      state.rainbowHue = (state.rainbowHue + 5) % 360;
      colorCtx.strokeStyle = `hsl(${state.rainbowHue}, 95%, 56%)`;
      colorCtx.lineWidth = size;
      colorCtx.beginPath();
      colorCtx.moveTo(p1.x, p1.y);
      colorCtx.lineTo(p2.x, p2.y);
      colorCtx.stroke();

      // Scatter sparkly star glitter dots!
      if (Math.random() < 0.65) {
        const sx = p2.x + (Math.random() - 0.5) * size * 1.6;
        const sy = p2.y + (Math.random() - 0.5) * size * 1.6;
        const sr = 2 + Math.random() * 4;
        colorCtx.fillStyle = '#ffffff';
        colorCtx.beginPath();
        colorCtx.arc(sx, sy, sr, 0, Math.PI * 2);
        colorCtx.fill();
        // tiny cross twinkle
        colorCtx.strokeStyle = '#fff9c4';
        colorCtx.lineWidth = 1.5;
        colorCtx.beginPath();
        colorCtx.moveTo(sx - sr * 1.8, sy);
        colorCtx.lineTo(sx + sr * 1.8, sy);
        colorCtx.moveTo(sx, sy - sr * 1.8);
        colorCtx.lineTo(sx, sy + sr * 1.8);
        colorCtx.stroke();
      }
    }

    colorCtx.restore();
  }

  function stampSticker(pt) {
    const px = Math.max(26, state.brushSize * 2.4);
    colorCtx.save();
    colorCtx.font = `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    colorCtx.textAlign = 'center';
    colorCtx.textBaseline = 'middle';
    const rot = (Math.random() - 0.5) * 0.25;
    colorCtx.translate(pt.x, pt.y);
    colorCtx.rotate(rot);
    colorCtx.fillText(state.sticker, 0, 0);
    colorCtx.restore();
    playSound('chime');
    pushHistory();
  }

  function pickEyedropper(pt) {
    const x = Math.max(0, Math.min(state.canvasW - 1, Math.floor(pt.x)));
    const y = Math.max(0, Math.min(state.canvasH - 1, Math.floor(pt.y)));
    const pixel = colorCtx.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
    selectColor(hex);
    showToast('💧 Обрано колір ' + hex.toUpperCase());
  }

  // --- Unified Pointer Events (Mouse + Touch + Pinch-to-Zoom!) ---
  canvasViewport.addEventListener('pointerdown', (e) => {
    canvasViewport.setPointerCapture(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch / pan gesture
    if (state.pointers.size === 2) {
      state.isDrawing = false;
      state.isPanning = false;
      state.isPinching = true;
      const pts = Array.from(state.pointers.values());
      state.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      state.pinchStartZoom = state.zoom;
      state.pinchStartCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      state.pinchStartPan = { x: state.panX, y: state.panY };
      return;
    }

    if (state.pointers.size > 2) return;

    // Hand tool or middle mouse button -> Pan
    if (state.tool === 'pan' || e.button === 1) {
      state.isPanning = true;
      state.panStartPt = { x: e.clientX, y: e.clientY };
      state.panOrigin = { x: state.panX, y: state.panY };
      return;
    }

    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (pt.x < 0 || pt.y < 0 || pt.x > state.canvasW || pt.y > state.canvasH) return;

    if (state.tool === 'fill') {
      if (smartFloodFill(pt.x, pt.y, state.color)) {
        playSound('pop');
        pushHistory();
      }
    } else if (state.tool === 'sticker') {
      stampSticker(pt);
    } else if (state.tool === 'eyedropper') {
      pickEyedropper(pt);
    } else {
      state.isDrawing = true;
      state.lastPt = pt;
      drawStrokeSegment(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
    }
  });

  canvasViewport.addEventListener('pointermove', (e) => {
    if (!state.pointers.has(e.pointerId)) return;
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (state.isPinching && state.pointers.size === 2) {
      const pts = Array.from(state.pointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const scaleRatio = dist / Math.max(10, state.pinchStartDist);
      state.zoom = Math.max(state.minZoom, Math.min(state.maxZoom, state.pinchStartZoom * scaleRatio));
      state.panX = state.pinchStartPan.x + (center.x - state.pinchStartCenter.x);
      state.panY = state.pinchStartPan.y + (center.y - state.pinchStartCenter.y);
      applyTransform();
      return;
    }

    if (state.isPanning) {
      state.panX = state.panOrigin.x + (e.clientX - state.panStartPt.x);
      state.panY = state.panOrigin.y + (e.clientY - state.panStartPt.y);
      applyTransform();
      return;
    }

    if (state.isDrawing && state.lastPt) {
      const pt = getCanvasPoint(e.clientX, e.clientY);
      drawStrokeSegment(state.lastPt, pt);
      state.lastPt = pt;
    }
  });

  function endPointer(e) {
    state.pointers.delete(e.pointerId);
    if (state.pointers.size < 2) {
      state.isPinching = false;
    }
    if (state.isPanning && state.pointers.size === 0) {
      state.isPanning = false;
    }
    if (state.isDrawing && state.pointers.size === 0) {
      state.isDrawing = false;
      state.lastPt = null;
      pushHistory();
    }
  }

  canvasViewport.addEventListener('pointerup', endPointer);
  canvasViewport.addEventListener('pointercancel', endPointer);

  // Mouse wheel zoom
  canvasViewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.14 : 0.88;
    setZoom(state.zoom * delta);
  }, { passive: false });

  // --- Save Final Artwork + Native Android Support + Confetti Celebration ---
  async function saveArtwork() {
    const out = document.createElement('canvas');
    out.width = state.canvasW;
    out.height = state.canvasH;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(colorCanvas, 0, 0);
    if (state.contourLock) {
      octx.drawImage(lineCanvas, 0, 0);
    }

    const safeName = (currentTitleEl.textContent || 'farbosvit').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    const fileName = `FarboSvit_${safeName}_${Date.now()}.png`;
    const dataUrl = out.toDataURL('image/png');
    const base64Data = dataUrl.split(',')[1];

    // Native Android APK (Capacitor) save & share
    const Cap = window.Capacitor;
    if (Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform()) {
      try {
        const Filesystem = Cap.Plugins && Cap.Plugins.Filesystem;
        const Share = Cap.Plugins && Cap.Plugins.Share;
        if (Filesystem) {
          // Try saving permanently to Documents/FarboSvit
          let savedUri = null;
          try {
            const docRes = await Filesystem.writeFile({
              path: `FarboSvit/${fileName}`,
              data: base64Data,
              directory: 'DOCUMENTS',
              recursive: true
            });
            savedUri = docRes.uri;
          } catch (docErr) {
            // Fallback to Cache for sharing
            const cacheRes = await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: 'CACHE'
            });
            savedUri = cacheRes.uri;
          }

          playSound('fanfare');
          launchConfetti();
          showToast('🎉 Збережено у Документи/FarboSvit!');

          if (Share && savedUri) {
            await Share.share({
              title: 'Мій малюнок у ФарбоСвіт',
              text: 'Подивись, як я розмалював(ла) у ФарбоСвіт! 🎨',
              url: savedUri,
              dialogTitle: 'Поділитися або зберегти малюнок'
            }).catch(() => {});
          }
          return;
        }
      } catch (nativeErr) {
        console.warn('Native save fallback:', nativeErr);
      }
    }

    // Standard Browser Download
    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();

    playSound('fanfare');
    launchConfetti();
    showToast('🎉 Шедевр збережено!');
  }

  // --- Confetti Celebration ---
  function launchConfetti() {
    const c = $('#confettiCanvas');
    const ctx = c.getContext('2d');
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const colors = ['#ff3b5c', '#ffd60a', '#2ec46b', '#00c2ff', '#8e6bff', '#ff7b00'];
    const parts = Array.from({ length: 95 }, () => ({
      x: c.width * (0.2 + Math.random() * 0.6),
      y: c.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 11,
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 90 + Math.random() * 40
    }));

    function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = false;
      parts.forEach((p) => {
        if (p.life <= 0) return;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.rot += p.vrot;
        p.life--;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      });
      if (alive) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, c.width, c.height);
      }
    }
    requestAnimationFrame(tick);
  }

  // --- Gallery Modal ---
  function renderGallery() {
    const grid = $('#galleryGrid');
    grid.innerHTML = '';

    const list = state.gallery.filter((item) => {
      if (state.activeCategory === 'all') return true;
      return item.category === state.activeCategory;
    });

    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:#647692;font-weight:800;">Тут поки порожньо. Додай своє фото або створи картинку з ШІ! ✨</div>';
      return;
    }

    list.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gallery-card' + (item.id === state.currentId ? ' active' : '');
      const hasProgress = Boolean(state.progressMap[item.id]);

      card.innerHTML = `
        ${hasProgress ? '<span class="badge-done">🎨 В роботі</span>' : ''}
        <div class="gallery-thumb">
          <img src="${item.dataUrl}" alt="${item.title}" loading="lazy" />
        </div>
        <div class="gallery-title">${item.title}</div>
      `;
      card.addEventListener('click', () => {
        loadPicture(item);
        closeModal('galleryModal');
        playSound('chime');
      });
      grid.appendChild(card);
    });
  }

  // --- OFFLINE SMART PHOTO-TO-COLORING ENGINE (Difference of Gaussians + Sobel) ---
  function processPhotoToSketch() {
    const img = state.uploadedPhotoImg;
    if (!img) return;

    const origCanvas = $('#origPreviewCanvas');
    const sketchCanvas = $('#sketchPreviewCanvas');
    const maxDim = 640;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (Math.max(w, h) > maxDim) {
      const r = maxDim / Math.max(w, h);
      w = Math.round(w * r);
      h = Math.round(h * r);
    }

    origCanvas.width = w;
    origCanvas.height = h;
    sketchCanvas.width = w;
    sketchCanvas.height = h;

    const octx = origCanvas.getContext('2d', { willReadFrequently: true });
    octx.drawImage(img, 0, 0, w, h);
    const src = octx.getImageData(0, 0, w, h).data;

    // 1. Grayscale Float32 array
    const n = w * h;
    const gray = new Float32Array(n);
    for (let i = 0, p = 0; i < src.length; i += 4, p++) {
      gray[p] = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
    }

    // Helper: fast separable box blur
    function boxBlur(input, radius) {
      const tmp = new Float32Array(n);
      const out = new Float32Array(n);
      const win = radius * 2 + 1;

      for (let y = 0; y < h; y++) {
        const row = y * w;
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          sum += input[row + Math.max(0, Math.min(w - 1, k))];
        }
        for (let x = 0; x < w; x++) {
          tmp[row + x] = sum / win;
          const addX = Math.min(w - 1, x + radius + 1);
          const remX = Math.max(0, x - radius);
          sum += input[row + addX] - input[row + remX];
        }
      }

      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          sum += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
        }
        for (let y = 0; y < h; y++) {
          out[y * w + x] = sum / win;
          const addY = Math.min(h - 1, y + radius + 1);
          const remY = Math.max(0, y - radius);
          sum += tmp[addY * w + x] - tmp[remY * w + x];
        }
      }
      return out;
    }

    const detail = parseInt($('#sketchDetail').value, 10); // 15..90
    const thick = parseInt($('#sketchThick').value, 10);   // 1..3
    const style = state.sketchStyle;

    // Smooth noise first
    const smooth = boxBlur(gray, 1);
    const sctx = sketchCanvas.getContext('2d');
    const outImg = sctx.createImageData(w, h);
    const od = outImg.data;

    if (style === 'pencil') {
      // Classic Color Dodge Pencil Sketch
      const blurR = thick === 1 ? 4 : thick === 2 ? 7 : 11;
      const blurred = boxBlur(smooth, blurR);
      const boost = 0.55 + (detail / 100) * 0.9;
      for (let p = 0; p < n; p++) {
        const invBlur = 255 - blurred[p];
        let val = invBlur >= 254 ? 255 : Math.min(255, (smooth[p] * 255) / (255 - invBlur));
        // Contrast stretch for clean white paper
        val = 255 - (255 - val) * boost;
        val = val > 225 ? 255 : Math.max(15, val);
        const idx = p * 4;
        od[idx] = od[idx + 1] = od[idx + 2] = val;
        od[idx + 3] = 255;
      }
    } else {
      // Clean Comic Coloring Book Outlines (Sobel + Adaptive local darkness)
      const wideBlur = boxBlur(smooth, 4);
      const edgeMag = new Float32Array(n);
      const threshold = 95 - detail * 0.78; // higher detail = lower threshold

      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const p = row + x;
          const gx =
            -smooth[p - w - 1] + smooth[p - w + 1]
            - 2 * smooth[p - 1] + 2 * smooth[p + 1]
            - smooth[p + w - 1] + smooth[p + w + 1];
          const gy =
            -smooth[p - w - 1] - 2 * smooth[p - w] - smooth[p - w + 1]
            + smooth[p + w - 1] + 2 * smooth[p + w] + smooth[p + w + 1];
          const mag = Math.hypot(gx, gy) * 0.45;
          const localDiff = Math.max(0, wideBlur[p] - smooth[p]) * 1.6;
          edgeMag[p] = mag + localDiff;
        }
      }

      // Optional thickening for coloring book lines
      const binary = new Uint8Array(n);
      for (let p = 0; p < n; p++) {
        binary[p] = edgeMag[p] > threshold ? 1 : 0;
      }

      let finalMask = binary;
      if (thick >= 2) {
        finalMask = new Uint8Array(n);
        const rad = thick === 3 ? 2 : 1;
        for (let y = rad; y < h - rad; y++) {
          for (let x = rad; x < w - rad; x++) {
            const p = y * w + x;
            if (binary[p]) {
              for (let dy = -rad; dy <= rad; dy++) {
                for (let dx = -rad; dx <= rad; dx++) {
                  if (dx * dx + dy * dy <= rad * rad) {
                    finalMask[(y + dy) * w + (x + dx)] = 1;
                  }
                }
              }
            }
          }
        }
      }

      for (let p = 0; p < n; p++) {
        const val = finalMask[p] ? 18 : 255;
        const idx = p * 4;
        od[idx] = od[idx + 1] = od[idx + 2] = val;
        od[idx + 3] = 255;
      }
    }

    sctx.putImageData(outImg, 0, 0);
  }

  // --- Optional Gemini AI Coloring Page Generator ---
  async function generateWithGemini() {
    const promptText = $('#geminiPrompt').value.trim();
    const apiKey = $('#geminiApiKey').value.trim();
    const statusEl = $('#aiStatus');

    if (!promptText) {
      showToast('Напиши, що саме намалювати!');
      return;
    }
    if (!apiKey) {
      statusEl.textContent = 'Встав свій Gemini API ключ (безкоштовний на aistudio.google.com) або скористайся вкладкою «З мого фото» без ключа!';
      statusEl.classList.remove('hidden');
      return;
    }

    localStorage.setItem('farbosvit_gemini_key', apiKey);
    statusEl.textContent = '✨ Малюємо розмальовку з ШІ... зачекай кілька секунд!';
    statusEl.classList.remove('hidden');
    $('#btnGenerateAi').disabled = true;

    try {
      const fullPrompt = `Kids coloring book page, clean thick black ink outlines on pure solid white background, no shading, no gray tones, no color, cute friendly style: ${promptText}`;
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
            generationConfig: { responseModalities: ['IMAGE', 'TEXT'] }
          })
        }
      );

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Помилка API (${resp.status}): перевір ключ або доступність моделі. ${errText.slice(0, 120)}`);
      }

      const json = await resp.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => p.inlineData && p.inlineData.data);
      if (!imgPart) {
        throw new Error('ШІ не повернув зображення. Спробуй інший опис!');
      }

      const mime = imgPart.inlineData.mimeType || 'image/png';
      const dataUrl = `data:${mime};base64,${imgPart.inlineData.data}`;
      const newItem = {
        id: 'ai_' + Date.now(),
        title: promptText.slice(0, 26),
        category: 'custom',
        dataUrl
      };
      state.gallery.unshift(newItem);
      loadPicture(newItem);
      closeModal('aiModal');
      playSound('fanfare');
      showToast('✨ ШІ-розмальовка готова!');
    } catch (err) {
      statusEl.textContent = '⚠️ ' + err.message;
    } finally {
      $('#btnGenerateAi').disabled = false;
    }
  }

  // --- Modals Helper ---
  function openModal(id) {
    $('#' + id).classList.remove('hidden');
    playSound('click');
  }
  function closeModal(id) {
    $('#' + id).classList.add('hidden');
  }

  // --- Wire All Event Listeners ---
  function bindEvents() {
    $('#btnGallery').addEventListener('click', () => {
      saveCurrentProgress();
      renderGallery();
      openModal('galleryModal');
    });

    $('#btnAiModal').addEventListener('click', () => openModal('aiModal'));
    $('#btnOpenAiFromGallery').addEventListener('click', () => {
      closeModal('galleryModal');
      openModal('aiModal');
    });

    $$('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    $$('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });

    // Gallery category pills
    $$('#catTabs .cat-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.activeCategory = pill.dataset.cat;
        $$('#catTabs .cat-pill').forEach((p) => p.classList.toggle('active', p === pill));
        renderGallery();
        playSound('click');
      });
    });

    // AI modal tabs
    $$('.ai-mode-tabs .mode-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const m = pill.dataset.aimode;
        $$('.ai-mode-tabs .mode-pill').forEach((p) => p.classList.toggle('active', p === pill));
        $('#aiPanePhoto').classList.toggle('active', m === 'photo');
        $('#aiPaneGemini').classList.toggle('active', m === 'gemini');
        playSound('click');
      });
    });

    // Photo Upload & Live Sketch Controls
    $('#photoFileInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          state.uploadedPhotoImg = img;
          $('#photoDropzone').classList.add('hidden');
          $('#photoConverterBox').classList.remove('hidden');
          processPhotoToSketch();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    $('#btnPickAnotherPhoto').addEventListener('click', () => {
      $('#photoFileInput').value = '';
      $('#photoFileInput').click();
    });

    $$('#sketchStyleBtns .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.sketchStyle = btn.dataset.style;
        $$('#sketchStyleBtns .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        processPhotoToSketch();
      });
    });

    $('#sketchDetail').addEventListener('input', (e) => {
      $('#detailVal').textContent = e.target.value;
      processPhotoToSketch();
    });

    $('#sketchThick').addEventListener('input', (e) => {
      $('#thickVal').textContent = e.target.value;
      processPhotoToSketch();
    });

    $('#btnUseSketch').addEventListener('click', () => {
      const dataUrl = $('#sketchPreviewCanvas').toDataURL('image/png');
      const newItem = {
        id: 'photo_' + Date.now(),
        title: 'Моє фото #' + (state.gallery.filter((x) => x.category === 'custom').length + 1),
        category: 'custom',
        dataUrl
      };
      state.gallery.unshift(newItem);
      loadPicture(newItem);
      closeModal('aiModal');
      playSound('fanfare');
      showToast('📸 Фото перетворено на розмальовку!');
    });

    // Gemini quick prompts & saved key
    const savedKey = localStorage.getItem('farbosvit_gemini_key');
    if (savedKey) $('#geminiApiKey').value = savedKey;

    $$('.chip-prompt').forEach((ch) => {
      ch.addEventListener('click', () => {
        $('#geminiPrompt').value = ch.dataset.p;
        playSound('click');
      });
    });
    $('#btnGenerateAi').addEventListener('click', generateWithGemini);

    // Top bar actions
    btnUndo.addEventListener('click', undo);
    btnRedo.addEventListener('click', redo);

    btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      btnSound.textContent = state.soundEnabled ? '🔊' : '🔇';
      showToast(state.soundEnabled ? '🔊 Звуки увімкнено' : '🔇 Звуки вимкнено');
    });

    $('#btnClear').addEventListener('click', () => {
      if (!confirm('Очистити всі кольори на цьому малюнку?')) return;
      colorCtx.fillStyle = '#ffffff';
      colorCtx.fillRect(0, 0, state.canvasW, state.canvasH);
      pushHistory();
      playSound('pop');
      showToast('✨ Аркуш очищено!');
    });

    $('#btnSave').addEventListener('click', saveArtwork);

    // Sliders & Custom color
    brushSizeSlider.addEventListener('input', (e) => {
      state.brushSize = parseInt(e.target.value, 10);
      updateBrushPreview();
    });
    mobileBrushSize.addEventListener('input', (e) => {
      state.brushSize = parseInt(e.target.value, 10);
      updateBrushPreview();
    });
    customColorInput.addEventListener('input', (e) => selectColor(e.target.value, false));

    // Contour Lock checkboxes
    chkContourLock.addEventListener('change', (e) => setContourLock(e.target.checked));
    mobileContourLock.addEventListener('change', (e) => setContourLock(e.target.checked));

    // Zoom controls
    $('#btnZoomIn').addEventListener('click', () => setZoom(state.zoom * 1.25));
    $('#btnZoomOut').addEventListener('click', () => setZoom(state.zoom / 1.25));
    $('#btnZoomReset').addEventListener('click', () => {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      applyTransform();
    });
    $('#btnZoomFit').addEventListener('click', fitCanvasToViewport);

    // Mobile dock tabs
    $$('.dock-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        $$('.dock-tab').forEach((t) => t.classList.toggle('active', t === tab));
        $$('.dock-pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + target));
        playSound('click');
      });
    });

    // Keyboard shortcuts (PC)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === '+' || e.key === '=') {
        setZoom(state.zoom * 1.2);
      } else if (e.key === '-') {
        setZoom(state.zoom / 1.2);
      }
    });

    window.addEventListener('resize', () => {
      fitCanvasToViewport();
    });
  }

  // --- Native Android Back Button & StatusBar Integration ---
  function initAndroidNative() {
    const Cap = window.Capacitor;
    if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;

    const StatusBar = Cap.Plugins && Cap.Plugins.StatusBar;
    if (StatusBar) {
      StatusBar.setBackgroundColor({ color: '#4cc3ff' }).catch(() => {});
    }

    const AppPlugin = Cap.Plugins && Cap.Plugins.App;
    if (AppPlugin) {
      let lastBackTime = 0;
      AppPlugin.addListener('backButton', () => {
        if (!$('#galleryModal').classList.contains('hidden')) {
          closeModal('galleryModal');
          return;
        }
        if (!$('#aiModal').classList.contains('hidden')) {
          closeModal('aiModal');
          return;
        }
        const now = Date.now();
        if (now - lastBackTime < 2000) {
          AppPlugin.exitApp();
        } else {
          lastBackTime = now;
          showToast('Натисни «Назад» ще раз, щоб вийти');
        }
      });
    }
  }

  // --- Boot ---
  initUIControls();
  bindEvents();
  initAndroidNative();
  if (state.gallery.length > 0) {
    loadPicture(state.gallery[0]);
  }
})();
