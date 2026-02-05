const cadFile = document.getElementById("cadFile");
const analyzeBtn = document.getElementById("analyzeBtn");
const sampleBtn = document.getElementById("sampleBtn");
const downloadBtn = document.getElementById("downloadBtn");
const analysisLog = document.getElementById("analysisLog");
const scadaCanvas = document.getElementById("scadaCanvas");

const KEYWORDS = {
  tank: ["TANK", "TK", "탱크", "STORAGE"],
  reservoir: ["RESERVOIR", "BASIN", "SUMP", "수조", "저수조"],
  blower: ["BLOWER", "FAN", "송풍기"],
  pump: ["PUMP", "P-", "펌프"],
  pipe: ["PIPE", "LINE", "배관", "P-"],
};

analyzeBtn.addEventListener("click", analyzeFile);
sampleBtn.addEventListener("click", () => {
  const sample = `
    LAYER EQUIP_TANK
    TEXT TANK-101
    TEXT TANK-102
    TEXT RESERVOIR-A
    TEXT PUMP-P101
    TEXT PUMP-P102
    TEXT BLOWER-B01
    TEXT BLOWER-B02
    TEXT PIPE-L001
    TEXT PIPE-L002
    TEXT PIPE-L003
    TEXT PIPE-L004
  `;
  const summary = analyzeCadText(sample);
  renderResult(summary, "sample.dxf");
});

downloadBtn.addEventListener("click", downloadCanvasAsPng);

async function analyzeFile() {
  const file = cadFile.files[0];
  if (!file) {
    analysisLog.textContent = "파일을 먼저 선택해 주세요.";
    return;
  }

  const filename = file.name.toLowerCase();
  if (!filename.endsWith(".dxf") && !filename.endsWith(".dwg") && !filename.endsWith(".txt")) {
    analysisLog.textContent = "지원 확장자는 .dxf, .dwg, .txt 입니다.";
    return;
  }

  const text = await file.text();
  if (!text.trim()) {
    analysisLog.textContent = "파일에서 텍스트를 읽지 못했습니다. DXF 파일로 변환 후 다시 시도해 주세요.";
    return;
  }

  const summary = analyzeCadText(text);
  renderResult(summary, file.name);
}

function analyzeCadText(raw) {
  const upper = raw.toUpperCase();
  const tokens = upper.split(/[^A-Z0-9가-힣_-]+/).filter(Boolean);

  const result = {
    tank: countByKeywords(tokens, KEYWORDS.tank),
    reservoir: countByKeywords(tokens, KEYWORDS.reservoir),
    blower: countByKeywords(tokens, KEYWORDS.blower),
    pump: countByKeywords(tokens, KEYWORDS.pump),
    pipe: countByKeywords(tokens, KEYWORDS.pipe),
  };

  Object.keys(result).forEach((key) => {
    result[key] = clamp(result[key], 1, key === "pipe" ? 12 : 6);
  });

  return result;
}

function countByKeywords(tokens, keywordList) {
  let count = 0;
  for (const token of tokens) {
    if (keywordList.some((word) => token.includes(word))) {
      count++;
    }
  }
  return count;
}

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function renderResult(summary, fileName) {
  analysisLog.textContent = [
    `[분석 파일] ${fileName}`,
    `탱크: ${summary.tank}`,
    `수조: ${summary.reservoir}`,
    `송풍기: ${summary.blower}`,
    `펌프: ${summary.pump}`,
    `배관 라인: ${summary.pipe}`,
    "",
    "※ 실제 프로젝트 적용 시 DWG/DXF 엔티티 파싱 라이브러리(dxf-parser 등) 연동 권장",
  ].join("\n");

  drawScada(summary);
  downloadBtn.disabled = false;
}

function drawScada(summary) {
  const bg = `<defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#122030" />
        <stop offset="100%" stop-color="#08111a" />
      </linearGradient>
      <style>
        .title{font:700 30px sans-serif;fill:#d9ecff}
        .tag{font:600 16px sans-serif;fill:#d2e7ff}
        .line{stroke:#59b5ff;stroke-width:6;fill:none}
        .pipe{stroke:#6ac5ff;stroke-width:8;fill:none;stroke-linecap:round}
      </style>
    </defs>
    <rect x="0" y="0" width="1400" height="900" fill="url(#bgGrad)" />
    <text x="30" y="50" class="title">SCADA Process Mimic</text>`;

  let equipment = "";

  for (let i = 0; i < summary.tank; i++) {
    const x = 120 + i * 180;
    equipment += `<g transform="translate(${x},130)">
      <rect x="0" y="0" width="120" height="180" rx="20" fill="#1d3f57" stroke="#76c8ff" stroke-width="4"/>
      <ellipse cx="60" cy="0" rx="60" ry="15" fill="#315f7e" stroke="#9dd8ff" stroke-width="4"/>
      <text x="15" y="215" class="tag">TANK-${i + 1}</text>
    </g>`;
  }

  for (let i = 0; i < summary.reservoir; i++) {
    const x = 130 + i * 230;
    equipment += `<g transform="translate(${x},380)">
      <rect x="0" y="0" width="170" height="110" rx="8" fill="#19344a" stroke="#6fc3ff" stroke-width="4"/>
      <path d="M8,72 L162,72" stroke="#6ad0ff" stroke-width="4"/>
      <text x="20" y="145" class="tag">RES-${i + 1}</text>
    </g>`;
  }

  for (let i = 0; i < summary.blower; i++) {
    const x = 860 + (i % 2) * 170;
    const y = 120 + Math.floor(i / 2) * 150;
    equipment += `<g transform="translate(${x},${y})">
      <circle cx="60" cy="60" r="45" fill="#25374d" stroke="#79c7ff" stroke-width="4" />
      <path d="M60,25 Q90,60 60,95 Q35,60 60,25" fill="#5cb8ff" opacity="0.8"/>
      <text x="0" y="128" class="tag">BLW-${i + 1}</text>
    </g>`;
  }

  for (let i = 0; i < summary.pump; i++) {
    const x = 850 + (i % 2) * 200;
    const y = 440 + Math.floor(i / 2) * 130;
    equipment += `<g transform="translate(${x},${y})">
      <rect x="0" y="0" width="130" height="80" rx="14" fill="#2f4359" stroke="#7fceff" stroke-width="4"/>
      <circle cx="105" cy="40" r="20" fill="#4fb3ff"/>
      <text x="10" y="105" class="tag">PUMP-${i + 1}</text>
    </g>`;
  }

  let pipes = "";
  for (let i = 0; i < summary.pipe; i++) {
    const y = 330 + i * 30;
    pipes += `<path class="pipe" d="M250,${y} C500,${y - 20} 700,${y + 20} 860,${y}"/>`;
  }

  scadaCanvas.innerHTML = bg + pipes + equipment;
}

function downloadCanvasAsPng() {
  const serialized = new XMLSerializer().serializeToString(scadaCanvas);
  const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 900;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#08111a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    URL.revokeObjectURL(url);

    const link = document.createElement("a");
    link.download = `scada-mimic-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };
  img.src = url;
}
