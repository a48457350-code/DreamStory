# 꿈나라 동화극장 (DreamStory)

5살 아이가 스마트폰·태블릿에서 주소만 접속해 동화책을 고르고, 그림을 보며 등장인물별 목소리로 들을 수 있는 **100% 무료 정적 웹앱(GitHub Pages / PWA)**입니다.

## 주요 특징
- **완전 무료 · 무서버 · 무로그인 · 무광고**: 외부 유료 API, API 키, 구독, Cloudflare 없이 GitHub Pages 정적 호스팅만으로 실행됩니다.
- **등장인물별 멀티 화자 음성 + 감정 연기 (1차 테스트 적용: `story001`)**:
  - `story001` (달나라에 간 아기 토끼): 오픈소스 로컬 신경망 TTS **Supertone Supertonic 3**로 등장인물 4명의 목소리를 사전 생성한 MP3 18개 적용 (감정 태그 `<laugh>`, `<sigh>`, 억양·속도 조절 포함).
  - `story002`, `story003`: `story001` 음성 품질 및 라이선스 검증 완료 후 일괄 적용 예정 (현재는 무료 브라우저 Web Speech API 폴백 유지).
- **배경음악(BGM) & 효과음(SFX)**: 자체 합성 무료 음원 내장, 대사 재생 중 BGM 자동 볼륨 감소(Ducking), 실제 음성 종료(`ended`) 이벤트 기반 자동 장면 전환.
- **잠자리 모드 & PWA**: 어두운 야간 테마, 10/20/30/60분 종료 타이머, `localStorage` 저장(즐겨찾기·최근 재생·이어 듣기·속도·자막·완독), 홈 화면 설치 및 오프라인 캐시 지원.

## 음성 생성 모델 및 공개 GitHub 재배포 라이선스 근거 (`story001`)
- **TTS 모델**: `Supertone/supertonic-3` (Hugging Face commit `724fb5abbf5502583fb520898d45929e62f02c0b`, 99M 파라미터, ONNX Runtime 로컬 CPU 추론)
- **Python SDK**: `supertonic` `v1.3.1` (MIT License)
- **공식 모델 페이지**: https://huggingface.co/Supertone/supertonic-3
- **공식 모델 라이선스 (BigScience Open RAIL-M License)**: https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE
  - **제6조 (The Output You Generate)**: *"Except as set forth herein, Licensor claims no rights in the Output You generate using the Model. You are accountable for the Output you generate and its subsequent uses. No use of the output can contravene any provision as stated in the License."*
  - 모델로 생성된 합법적 출력물(어린이 창작 동화 MP3 음성 파일)에 대해 라이선스 제공자가 권리를 주장하지 않으므로, 공개 GitHub 저장소 및 GitHub Pages를 통한 무료 재배포가 허용됩니다.
- **공식 코드 저장소 (MIT License)**: https://github.com/supertone-inc/supertonic
- **폴백 브라우저 음성**: W3C Web Speech API (https://webaudio.github.io/web-speech-api/)

## `story001` 캐릭터별 음성 매핑
| 등장인물 | Supertonic 3 프리셋 | 음성 특징 및 연기 |
|---|---|---|
| 해설자 | `F2` | 따뜻하고 차분한 동화 구연 목소리 |
| 아기 토끼 몽이 | `F4` | 높고 발랄한 아기 토끼 목소리 (웃음·하품 감정 연기) |
| 별빛 아기 구름 | `M1` | 밝고 친근한 소년 톤 아기 구름 목소리 (웃음 감정 연기) |
| 달님 할머니 | `F3` | 포근하고 여유로운 할머니 목소리 |

## GitHub Pages 배포 방법
1. 압축을 푼 폴더의 모든 파일을 GitHub 저장소 루트에 업로드합니다.
2. 저장소 **Settings → Pages → Source: Deploy from a branch (`main` / `/ (root)`)**를 저장하면 즉시 접속할 수 있습니다.


## v1.1.0 업데이트
- 첫 번째 동화 AI 생성 음성 표시, MP3 오류 시 중복 폴백 방지, 캐시 버전 갱신 및 다른 프로젝트 캐시 보존. MP3 Range 요청은 서버가 처리합니다.

- v1.1.1: HTML/JS/CSS/동화 데이터에 버전 쿼리를 사용해 브라우저 HTTP 캐시와 서비스워커 캐시 불일치를 방지.
