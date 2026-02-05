const fileInput = document.getElementById('fileInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const downloadBtn = document.getElementById('downloadBtn');
const statusLabel = document.getElementById('status');
const sourceCanvas = document.getElementById('sourceCanvas');
const resultCanvas = document.getElementById('resultCanvas');
const deviceList = document.getElementById('deviceList');

const sourceCtx = sourceCanvas.getContext('2d');
const resultCtx = resultCanvas.getContext('2d');
let resultReady = false;

const PALETTE = {
  '탱크': '#00c6ff',
  '수조': '#2ad37f',
  '송풍기': '#ff9f1a',
  '펌프': '#ff6384',
  '배관': '#5ed8ff'
};

function setupCanvasSize(w, h) {
  sourceCanvas.width = w;
  sourceCanvas.height = h;
  resultCanvas.width = w;
  resultCanvas.height = h;
}

function classifyDevice(box) {
  const ratio = box.w / box.h;
  const squareLike = ratio > 0.8 && ratio < 1.25;
  if (ratio > 3 || ratio < 0.33) return '배관';
  if (box.fill > 0.72 && squareLike) return '탱크';
  if (ratio > 1.4 && box.fill > 0.6) return '수조';
  if (box.edgeDensity > 0.3 && squareLike) return '송풍기';
  if (squareLike) return '펌프';
  return '배관';
}

function detectDevices() {
  const { width, height } = sourceCanvas;
  const img = sourceCtx.getImageData(0, 0, width, height);
  const data = img.data;

  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const gray = (r * 0.3 + g * 0.59 + b * 0.11);
    mask[i] = gray < 165 ? 1 : 0;
  }

  const visited = new Uint8Array(width * height);
  const boxes = [];
  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (!mask[start] || visited[start]) continue;

      let minX = x, minY = y, maxX = x, maxY = y;
      let count = 0;
      let edgeHit = 0;
      const queue = [start];
      visited[start] = 1;

      while (queue.length) {
        const p = queue.pop();
        const px = p % width;
        const py = (p / width) | 0;
        count++;
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;

        let openSides = 0;
        for (const [dx, dy] of dirs) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const np = ny * width + nx;
          if (!mask[np]) openSides++;
          if (mask[np] && !visited[np]) {
            visited[np] = 1;
            queue.push(np);
          }
        }
        if (openSides > 0) edgeHit++;
      }

      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const area = w * h;
      if (count < 180 || area < 200) continue;

      boxes.push({
        x: minX, y: minY, w, h,
        fill: count / area,
        edgeDensity: edgeHit / count
      });
    }
  }

  boxes.sort((a, b) => (a.y - b.y) || (a.x - b.x));
  return boxes.slice(0, 45).map(b => ({ ...b, type: classifyDevice(b) }));
}

function drawGrid(ctx, w, h) {
  ctx.fillStyle = '#071325';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1a3658';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y <= h; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
}

function drawDevice(ctx, d) {
  const color = PALETTE[d.type] || '#cccccc';
  const cx = d.x + d.w / 2;
  const cy = d.y + d.h / 2;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;

  if (d.type === '탱크') {
    const r = Math.min(d.w, d.h) / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  } else if (d.type === '수조') {
    ctx.strokeRect(d.x, d.y, d.w, d.h);
    ctx.beginPath(); ctx.moveTo(d.x + 6, cy); ctx.lineTo(d.x + d.w - 6, cy); ctx.stroke();
  } else if (d.type === '송풍기') {
    const r = Math.min(d.w, d.h) / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    for (const angle of [0, 120, 240]) {
      const rad = angle * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * (r - 4), cy + Math.sin(rad) * (r - 4));
      ctx.stroke();
    }
  } else if (d.type === '펌프') {
    ctx.strokeRect(d.x, d.y + d.h * .25, d.w, d.h * .5);
    ctx.beginPath();
    ctx.ellipse(cx, d.y + d.h * .25, d.w * .2, d.h * .25, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(d.x, cy); ctx.lineTo(d.x + d.w, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(d.x + d.w - 10, cy - 8); ctx.lineTo(d.x + d.w, cy); ctx.lineTo(d.x + d.w - 10, cy + 8); ctx.stroke();
  }

  ctx.fillStyle = '#10253f';
  ctx.fillRect(d.x, Math.max(0, d.y - 18), 72, 18);
  ctx.fillStyle = '#d6e9ff';
  ctx.font = '12px sans-serif';
  ctx.fillText(d.type, d.x + 4, Math.max(12, d.y - 4));
}

function renderResult(devices) {
  const w = resultCanvas.width;
  const h = resultCanvas.height;
  drawGrid(resultCtx, w, h);

  resultCtx.fillStyle = '#0f2742';
  resultCtx.fillRect(0, 0, w, 34);
  resultCtx.fillStyle = '#96ddff';
  resultCtx.font = 'bold 14px sans-serif';
  resultCtx.fillText('SCADA Auto Layout Preview', 10, 22);

  devices.forEach(d => drawDevice(resultCtx, d));
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (!file) return;

  const img = new Image();
  img.onload = () => {
    setupCanvasSize(img.width, img.height);
    sourceCtx.drawImage(img, 0, 0);
    drawGrid(resultCtx, img.width, img.height);
    deviceList.innerHTML = '';
    statusLabel.textContent = '이미지 로드 완료. 분석 버튼을 눌러주세요.';
    resultReady = false;
    downloadBtn.disabled = true;
  };
  img.src = URL.createObjectURL(file);
});

analyzeBtn.addEventListener('click', () => {
  if (!sourceCanvas.width) {
    statusLabel.textContent = '먼저 도면 이미지를 업로드해주세요.';
    return;
  }

  const devices = detectDevices();
  renderResult(devices);
  deviceList.innerHTML = '';

  if (!devices.length) {
    deviceList.innerHTML = '<li>검출된 장치가 없습니다. 더 선명한 도면 이미지를 사용해보세요.</li>';
  } else {
    devices.forEach((d, i) => {
      const li = document.createElement('li');
      li.textContent = `${i + 1}. ${d.type} - 좌표(${d.x}, ${d.y}), 크기(${d.w}×${d.h})`;
      deviceList.appendChild(li);
    });
  }

  statusLabel.textContent = `분석 완료: ${devices.length}개 장치 후보 검출`;
  resultReady = true;
  downloadBtn.disabled = false;
});

downloadBtn.addEventListener('click', () => {
  if (!resultReady) return;
  const link = document.createElement('a');
  link.href = resultCanvas.toDataURL('image/png');
  link.download = `scada-design-${Date.now()}.png`;
  link.click();
});
