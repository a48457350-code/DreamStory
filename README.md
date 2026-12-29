# 꿈나라 동화극장 (DreamStory) v1.2.1

5살 아이가 스마트폰·태블릿에서 주소만 접속해 동화책을 고르고, 그림을 보며 전문 동화 성우 같은 캐릭터별 한국어 목소리로 들을 수 있는 **100% 무료 정적 웹앱(GitHub Pages / PWA)**입니다.

## v1.2.1 주요 개선 사항
- **동화 3편 전체(54개 대사) Qwen3-TTS 1.7B VoiceDesign 음색 적용 완료**:
  - `story001` (달나라에 간 아기 토끼): 18개 대사 MP3
  - `story002` (방귀쟁이 아기 공룡): 18개 대사 MP3
  - `story003` (별을 잃어버린 작은 여우): 18개 대사 MP3
- **캐릭터별 음색 일관성 유지**: `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign`으로 7개 캐릭터(해설자, 아기 토끼, 아기 구름, 할머니, 아기 공룡, 여우, 곰)의 마스터 음색을 확정한 뒤, `Qwen/Qwen3-TTS-12Hz-0.6B-Base`로 전 장면의 동일 캐릭터 음색이 달라지지 않도록 일관 합성했습니다.
- **균일 음량 및 BGM 덕킹**: 54개 모든 대사를 `-16 LUFS` 기준으로 정규화했으며, 대사 재생 중 배경음악 볼륨을 자동으로 낮춰(`0.07~0.08`) 아이가 대사를 또렷하게 들을 수 있습니다.
- **PWA 캐시 v1.2.1 갱신**: `sw.js`의 `SHELL_CACHE`(`dreamstory-shell-v1.2.1`)와 `MEDIA_CACHE`(`dreamstory-media-v1.2.1`)를 갱신해 기존 버전 캐시를 자동 정리합니다.

## 공식 모델 및 공개 GitHub 재배포 라이선스
- **모델**: `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` + `Qwen/Qwen3-TTS-12Hz-0.6B-Base`
- **라이선스**: **Apache License 2.0** (https://github.com/QwenLM/Qwen3-TTS / https://www.apache.org/licenses/LICENSE-2.0)
- **비용 및 재배포**: 유료 API·API 키·구독 없이 로컬 CPU에서 사전 생성한 MP3 파일이며, 모델/코드는 Apache 2.0이며, 생성물의 제3자 권리는 별도입니다. 첨부 제작 기록상 자체 설계 음색으로 생성했습니다. (상세 내용: `LICENSE_AUDIO.txt`)

## GitHub Pages 배포 방법
1. `DreamStory-v1.2-QWEN-ALL.zip` 압축을 푼 `DreamStory` 폴더 안의 모든 파일을 GitHub 저장소 루트에 업로드합니다.
2. **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)** 저장 후 접속하면 바로 이용할 수 있습니다.

## v1.2.1 안정화
- DreamStory 전용 구버전 캐시만 삭제하고 모든 정적 리소스와 MP3 URL에 버전을 부여합니다.
- 캐시된 전체 MP3는 단일 byte range에 206을 반환하고 미캐시 MP3는 전체 파일을 저장한 뒤 206을 반환하며 실패 시 원래 Range를 서버로 전달합니다.
- 실패 시 TTS 전환을 한 번만 실행하며 자동재생 제한 시 MP3 재시도 안내를 표시합니다.
- AI 음성 및 기기 대체 TTS를 표시합니다. 오프라인 재생은 해당 파일의 캐시 여부에 따라 달라집니다.
