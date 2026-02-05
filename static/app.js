const fileInput = document.getElementById('fileInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const statusLabel = document.getElementById('status');
const srcPreview = document.getElementById('srcPreview');
const resultPreview = document.getElementById('resultPreview');
const deviceList = document.getElementById('deviceList');

fileInput.addEventListener('change', () => {
  const f = fileInput.files?.[0];
  if (!f) return;
  srcPreview.src = URL.createObjectURL(f);
  statusLabel.textContent = '이미지 로드 완료';
  resultPreview.removeAttribute('src');
  deviceList.innerHTML = '';
});

analyzeBtn.addEventListener('click', async () => {
  const f = fileInput.files?.[0];
  if (!f) {
    statusLabel.textContent = '먼저 이미지를 선택하세요.';
    return;
  }

  const fd = new FormData();
  fd.append('file', f);

  try {
    statusLabel.textContent = '서버 분석 중...';
    const res = await fetch('/api/analyze', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '분석 실패');

    resultPreview.src = `${data.resultImage}?v=${Date.now()}`;
    statusLabel.textContent = `완료: ${data.deviceCount}개 검출`;
    deviceList.innerHTML = '';

    if (!data.devices.length) {
      deviceList.innerHTML = '<li>검출 장치 없음</li>';
      return;
    }

    data.devices.forEach((d, i) => {
      const li = document.createElement('li');
      li.textContent = `${i + 1}. ${d.kind} (${d.x}, ${d.y}) ${d.w}x${d.h}, score=${Number(d.score).toFixed(2)}`;
      deviceList.appendChild(li);
    });
  } catch (e) {
    statusLabel.textContent = `오류: ${e.message}`;
  }
});
