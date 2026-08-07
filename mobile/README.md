# 타코야키 박스 — 안드로이드 앱

설치판 PC 앱과 같은 구조의 안드로이드 앱입니다. 화면(렌더러)이 APK 안에 들어있고, 서버와는 API·소켓으로만
통신합니다. **브라우저로 서버 주소를 여는 방식이 아닙니다** — 앱은 서버가 서빙하는 웹판(`webdist` HTTP 응답)을
거치지 않고 자기 안에 든 화면을 띄웁니다.

## 빌드하기

필요한 것: **Android Studio** (또는 Android SDK) + **JDK 17 이상**.

```bash
cd mobile
npm install
npm run build:apk
```

APK 위치: `android/app/build/outputs/apk/debug/app-debug.apk`

폰에 옮겨서 설치하면 됩니다(설정에서 '출처를 알 수 없는 앱' 허용 필요). 스토어에 안 올리므로 디버그 서명으로
충분하고, 계정 등록이나 비용도 없습니다.

Android Studio에서 열어 실행/디버깅하려면:

```bash
npm run sync && npm run open
```

## 설정 — `app.config.json` 한 파일만 고치면 됩니다

| 항목 | 설명 |
|---|---|
| `serverUrl` | 접속할 서버 주소. 비워두면 앱 첫 화면에서 직접 입력합니다(설치판과 동일). |
| `appName` | 홈 화면에 뜰 이름. |
| `appId` | 안드로이드 패키지 이름. **한 번 정하면 바꾸지 마세요** — 바꾸면 다른 앱으로 취급돼 기존 설치본과 데이터가 분리됩니다. |

고친 뒤에는 `npm run sync` 를 다시 돌려야 반영됩니다.

`serverUrl` 은 저장된 값이 **없을 때만** 채워집니다. 앱에서 서버를 직접 바꾼 사용자의 설정을 재설치가
되돌리지 않도록 한 것입니다.

## 서버 버전을 맞춰야 합니다

앱에 담기는 화면은 **레포 루트의 `webdist` 폴더**입니다. 서버(`src/`)와 같은 배포본에서 나온 폴더라,
레포를 통째로 갱신하는 한 앱과 서버의 버전이 자동으로 맞습니다.

서버가 앱보다 구버전이면 로그인 시 **"서버 업데이트 필요"** 경고가 뜹니다. 현재 버전은 이렇게 확인합니다:

- 서버 — 브라우저에서 `<서버주소>/health` 를 열어 `"ver"` 값 확인
- 레포 — `src/protocol.ts` 의 `SERVER_VERSION`

둘이 다르면 새 서버 배포본으로 `src/` 와 `webdist/` 를 **함께** 갱신하고, 서버를 재배포한 뒤
`npm run sync` 로 앱을 다시 빌드하세요.

## 평문(http) 서버에 대하여

`serverUrl` 이 `http://` 면 준비 스크립트가 자동으로 두 가지를 켭니다:

1. `allowMixedContent` — 앱 화면은 `https://localhost` origin 이라, 그대로 두면 http 서버 호출이 차단됩니다
2. `network_security_config.xml` 에 그 호스트만 평문 허용 — 안드로이드 9부터 http 가 기본 차단입니다

**앱 전체가 아니라 그 서버 하나에만** 열립니다. 다만 평문이라 아이디·비밀번호가 암호화 없이 오갑니다.
서버에 HTTPS를 붙이면(Cloudflare Tunnel, Caddy 등) `serverUrl` 을 `https://` 로 바꾸고 다시 준비하는 것만으로
이 예외가 사라집니다.

## 손댄 곳

Capacitor 기본값으로 이미 되는 것(확인 완료 — `@capacitor/android` 소스 기준):

- `domStorageEnabled` · `javaScriptEnabled` — `Bridge.java:583-584`
- `mediaPlaybackRequiresUserGesture=false` (BGM 자동재생) — `Bridge.java:586`
- `onShowFileChooser` (스탠딩·두상·토큰·BGM 업로드) — `BridgeWebChromeClient.java:281`
- WebSocket — WebView에서 그대로 동작

직접 붙인 것:

| 파일 | 하는 일 |
|---|---|
| `src/android-download.js` | 채팅 로그 저장이 `Blob` + `createObjectURL` 방식인데 안드로이드 WebView가 `blob:` 을 `DownloadListener` 로 넘겨주지 않아 먹통이 됩니다. 클릭을 가로채 blob을 읽어 네이티브로 넘깁니다. 브라우저에서는 스스로 빠집니다. |
| `android/.../DownloadBridge.java` | 넘어온 데이터를 기기 '다운로드' 폴더에 저장. 안드로이드 10+ 는 MediaStore, 그 아래는 직접 쓰기. |
| `android/.../MainActivity.java` | 위 둘을 이어주는 `TacoyakiDownload` 인터페이스 등록. |

## 아직 안 되는 것

**확장팩(`.tkext`)** 은 앱에서 동작하지 않습니다. 웹 번들에 로더(`window.tacoyakiHost` 브릿지, `dottown://`
스킴, 설정 화면의 설치 버튼)는 다 들어있지만, 설치·목록·삭제가 전부 `window.api.expansions` — Electron
메인 프로세스 IPC — 를 타기 때문입니다. 브라우저와 앱에는 `window.api` 가 없어 다음을 돌려줍니다:

> 확장팩을 사용할 수 없는 환경입니다.

사용설명서 13장에도 `(Windows/데스크톱 앱 전용.)` 이라고 적혀 있습니다. 되게 하려면 `window.api.expansions`
자리에 브라우저 구현(zip 해제 + IndexedDB + `dottown://` → Blob URL 매핑)을 끼워야 하고, 이건 별도 작업입니다.
