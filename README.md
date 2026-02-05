# SCADA 도면 자동 분석/디자인 (Python + OpenCV)

이 프로젝트는 AutoCAD 도면 이미지를 업로드하면,
Python(OpenCV) 서버에서 장치 후보를 분석해 SCADA 스타일 결과 이미지를 생성합니다.

## 왜 Python 기반인가?
이전 브라우저-only 분석보다 OpenCV 전처리/윤곽선 분석이 안정적이라
도면 노이즈/해상도 변화 대응이 더 좋습니다.

## 기능
- 도면 이미지 업로드
- 탱크/수조/송풍기/펌프/배관 후보 분류
- 위치/크기/신뢰점수(score) 반환
- SCADA 스타일 결과 이미지 렌더링

## 실행
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python backend/app.py
```

접속: `http://localhost:8000`

## 파일 구조
- `backend/app.py`: 분석 API + SCADA 렌더링
- `templates/index.html`: UI
- `static/app.js`: 업로드/분석 요청/결과 렌더
- `static/style.css`: 대시보드 스타일
