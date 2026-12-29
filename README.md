# 🌙 꿈나라 동화극장 (DreamStory v1.0 — Web Speech API Edition)

5살 아이가 스마트폰이나 태블릿에서 인터넷 주소만 접속하면 직접 그림책을 고르고, 파스텔톤 삽화를 보면서 **등장인물별 다양한 목소리**로 동화를 들을 수 있는 **100% 무료·공개 GitHub 재배포 안전 어린이 전용 웹앱**입니다.

- **유료 API / API 키 / 서버 / 로그인 / 광고 없음**
- **GitHub Pages 정적 호스팅 전용** (모든 경로 상대 경로 구성)
- **무료 브라우저 내장 Web Speech API(`window.speechSynthesis`) 전용** — 재배포 권한을 확인할 수 없는 외부 TTS MP3 파일을 포함하지 않음
- **1차 완성 동화 3편** + **50편 확장 가능 구조** (나머지 47편은 실제 제작 전까지 완성된 것처럼 표시하지 않음)

---

## 1. 1차 테스트 동화 3편 구성

| ID | 제목 | 장르 | 장면 수 | 대사 수 | 용량 |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `story001` | 달나라에 간 아기 토끼 | 마법과 모험 (잠자리 추천) | 6장면 | 18문장 | 689 KB |
| `story002` | 방귀쟁이 아기 공룡 | 동물 친구 | 6장면 | 18문장 | 901 KB |
| `story003` | 별을 잃어버린 작은 여우 | 잠자리 동화 (잠자리 추천) | 6장면 | 18문장 | 994 KB |

- 기존 AI 생성 파스텔 표지 3장(`800×600` WebP) + 장면 삽화 18장(`1280×720` WebP) + 앱 아이콘 4장(PNG)과 디자인은 그대로 유지됩니다.
- 등장인물 프로필은 향후 50편 확장을 대비해 11종(`해설자`, `토끼`, `곰`, `여우`, `공룡`, `공주`, `왕자`, `마법사`, `괴물`, `할머니`, `아기`) 모두 `data/characters.json`에 정의되어 있습니다.

---

## 2. 무료 사용 및 재배포 라이선스 근거

| 구성 요소 | 적용 기술 | 런타임 비용 | 공식 표준 / 라이선스 근거 |
| :--- | :--- | :---: | :--- |
| 호스팅 | GitHub Pages (정적 HTML/CSS/JS) | 0원 | 무료 정적 호스팅 |
| 캐릭터 음성 | 브라우저 내장 **Web Speech API (`window.speechSynthesis`)** | 0원 | 음성 파일 재배포 없음(사용자 기기 OS 한국어 음성 사용). 공식 명세: [W3C Web Speech API](https://webaudio.github.io/web-speech-api/), [MDN Web Speech API](https://developer.mozilla.org/ko/docs/Web/API/Web_Speech_API) |
| 배경음악(3종) 및 효과음(8종) | Python(NumPy/SciPy)으로 직접 수학 합성한 오리지널 MP3 | 0원 | 100% 자체 합성 음원, 제3자 저작권 없음 |
| 프론트엔드 & 저장소 | 순수 HTML5 / CSS3 / Vanilla JS + `localStorage` | 0원 | 외부 CDN·유료 API 호출 0건, 개인정보 외부 전송 없음 |

---

## 3. GitHub Pages 배포 설명서

1. GitHub에 새 저장소(예: `DreamStory`)를 생성합니다.
2. 본 ZIP 압축을 해제한 뒤 `DreamStory/` 폴더 내부의 모든 파일(`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `data/`, `stories/`, `sounds/`, `icons/`, `tests/`, `README.md`)을 저장소 루트(`main` 브랜치)에 업로드합니다.
3. 저장소 상단 **Settings → Pages**에서 `Deploy from a branch` → `main` / `/ (root)`를 선택하고 **Save**를 누릅니다.
4. 생성된 주소(`https://<계정명>.github.io/DreamStory/`)로 스마트폰·태블릿·PC 브라우저에서 바로 접속합니다.

---

## 4. 기능별 검증 결과 (실제 검증 vs. 미검증 항목)

`node tests/verify_project.js` 및 Python(`Pillow`, `ffprobe`)으로 자동 검증을 완료했습니다.

### ✅ 실제 검증 완료 항목
- **JavaScript 문법 검사**: `node --check`로 `storage.js`, `voice.js`, `player.js`, `app.js`, `sw.js` 오류 0건 확인
- **미검증 대사 MP3 완전 제거 확인**: `stories/story001~003/audio` 폴더 및 `story.json`의 `audio` 참조 0건 확인
- **표지·장면 삽화·BGM·효과음 무결성**: WebP 21장 + PNG 아이콘 4장 + 자체 합성 MP3 11개(BGM 3 + SFX 8) 손상 0건 확인
- **GitHub Pages 상대 경로 & 유료 API 검사**: 핵심 소스 8개 파일에서 루트 절대경로(`/`) 및 외부 HTTP/유료 API 호출 0건 확인
- **localStorage 저장 로직**: 즐겨찾기, 진행 위치(이어 듣기), 완독 표시, 속도·잠자리·한국어 음성 설정 저장·복원 단위 테스트 통과
- **Web Speech API 음성 엔진 로직**: 캐릭터별 성별/음높이/속도 자동 분배(토끼 vs 곰), 단조 증가 `playbackToken` 중복 방지, 대사 중 BGM 자동 감소(ducking), `stopAll()` 즉시 정지 단위 테스트 통과

### ⚠️ 미검증 항목 (실제 스마트폰/브라우저 환경에서 확인 필요)
- **안드로이드 Chrome / 아이폰 Safari 실기기 한국어 음성 출력 품질 및 가로/세로 화면 렌더링**: Web Speech API는 기기 OS(Android Google TTS, iOS 한국어 Siri/VoiceOver 음성 등)에 설치된 한국어 음성에 따라 음질과 다중 음성 개수가 달라지므로 배포 후 실기기에서 직접 확인해야 합니다.
- **실기기 PWA 홈 화면 설치 및 오프라인 재생**: HTTPS 환경(GitHub Pages 배포 후)에서 확인해야 합니다.
- **장시간 반복 재생 시 실기기 브라우저 메모리/TTS 안정성**: 코드상 `cancel()` 후 45ms 지연 및 단일 오디오 인스턴스 재사용을 적용했으나, 실기기 장시간 테스트는 미검증 상태입니다.

---

## 5. 동화 50편 확장 방법 및 예상 용량

1. `stories/story004/` 폴더에 `cover.webp`, `images/scene01~06.webp`, `story.json`을 추가합니다.
2. `data/stories.json`의 `stories` 배열에 항목 1개만 추가하면 핵심 코드 수정 없이 자동 반영됩니다.
3. **최종 50편 예상 용량 (실측 기준)**:
   - 현재 3편 합계: `story001` (689 KB) + `story002` (901 KB) + `story003` (994 KB) = **2.52 MB** (편당 평균 **861 KB**)
   - 공통 자산(코드 + BGM 3종 + 효과음 8종 + 아이콘 4종): **1.24 MB**
   - 현재 프로젝트 전체 용량 (3편 기준): **3.76 MB**
   - **최종 50편 예상 전체 용량**: **약 43.3 MB** (GitHub Pages 권장 상한 1 GB 대비 약 4.2%)
