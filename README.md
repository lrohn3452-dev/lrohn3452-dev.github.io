# VoltMate 배포 안내 (GitHub + Vercel)

## 폴더 구성
```
index.html        사이트 화면
api/juso.js       주소 검색 서버 함수 (환경변수 JUSO_KEY 필요)
api/coord.js      건물 좌표 서버 함수 (선택, 환경변수 JUSO_COORD_KEY)
api/share.js      QR 공유 문서 저장·목록·삭제 (Vercel Blob)
api/upload.js     도면 이미지 직접 업로드 토큰 발급 (Vercel Blob)
vercel.json       서울 리전(icn1) 실행 설정
package.json      서버 함수 설정
lib/ geo/ lang/ core/   지도·PDF·OCR에 쓰는 파일 (그대로 두세요)
```

## 1. GitHub에 올리기
1. github.com에서 New repository로 저장소를 만듭니다 (예: voltmate).
2. "uploading an existing file"을 누르고, 이 폴더 안의 파일과 폴더를 전부 끌어다 놓습니다.
3. Commit changes를 누릅니다. api, lib, geo, lang, core 폴더가 그대로 올라갔는지 확인하세요.

## 2. Vercel로 배포
1. vercel.com에 GitHub 계정으로 로그인합니다.
2. Add New → Project에서 voltmate 저장소를 Import하고 Deploy를 누릅니다.
3. 배포가 끝나면 `https://프로젝트이름.vercel.app` 주소가 나옵니다. 이 주소를 복사해 두세요.

## 3. 주소정보누리집 승인키 받기
business.juso.go.kr → API 신청에서 신청합니다.
- **도로명주소 "검색 API"** (필수): URL 칸에 2단계에서 받은 vercel.app 주소를 적습니다. 팝업 API 키로는 동작하지 않아요.
- **좌표제공 "검색 API"** (선택): 받아서 넣으면 고른 주소의 건물 위치에 정확히 핀이 꽂힙니다. 없으면 읍·면·동 중심으로 표시돼요.
- 공개해서 계속 쓸 거라면 서비스 용도를 "운영"으로 받으세요. "개발" 키는 7/30/90일 뒤 만료됩니다.

## 4. 승인키 넣기
Vercel 프로젝트 → Settings → Environment Variables
- `JUSO_KEY` = 도로명주소 검색 API 승인키
- `JUSO_COORD_KEY` = 좌표제공 검색 API 승인키 (선택)

저장한 뒤 Deployments → 가장 위 배포의 ⋯ → **Redeploy**를 눌러야 적용됩니다.

## 5. 동작 확인
- 브라우저에서 `https://내주소.vercel.app/api/juso?q=세종대로` 를 열어 주소 목록(JSON)이 나오면 성공입니다.
- 사이트 → 도면 분석 → "도면 위치 · 3D 지도" 카드의 주소 검색에서 검색 후 결과를 고르세요.

## 알아둘 점
- 승인키는 서버(환경변수)에만 있고 화면 코드에는 들어가지 않습니다.
- QR 공유: 도면 이미지와 공유 정보는 Vercel Blob 저장소(voltmate-blob, 서울)에 저장됩니다. 서버 함수 api/share.js, api/upload.js가 처리하며, 목록·수정·삭제는 QR을 만든 브라우저(기기)에서만 됩니다. 브라우저 데이터를 지우면 목록에서는 사라지지만 이미 만든 QR은 계속 열립니다.
- Vercel 무료(Hobby) 플랜은 개인·비상업용입니다.
