// 서버 폴더의 webdist 를 앱에 심을 www 로 복사하고, 서버 주소를 미리 박아넣는다.
//
// webdist 를 앱 안에 두는 이유: 화면(렌더러)이 APK 에 들어있어야 "브라우저로 서버 주소 여는 것"이
// 아니라 설치판 PC 앱과 같은 구조가 된다. 서버와는 API·소켓으로만 통신한다.
//
// 항상 <레포루트>/webdist 를 쓴다 — Railway 가 배포하는 그 폴더라, 앱과 서버의 버전이 자동으로 맞는다.
// (서버가 구버전이면 앱이 "서버 업데이트 필요" 경고를 띄우므로 이 일치가 중요하다.)
import { cp, rm, readFile, writeFile, access } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileRoot = resolve(here, '..')
const webdist = resolve(mobileRoot, '..', 'webdist')
const www = join(mobileRoot, 'www')

const cfg = JSON.parse(await readFile(join(mobileRoot, 'app.config.json'), 'utf8'))
const serverUrl = String(cfg.serverUrl ?? '').trim().replace(/\/+$/, '')

try {
  await access(join(webdist, 'index.html'))
} catch {
  console.error(`[prepare] ${webdist}/index.html 이 없습니다.`)
  console.error('[prepare] 서버 배포 폴더의 webdist 를 레포 루트에 두고 다시 실행하세요.')
  process.exit(1)
}

await rm(www, { recursive: true, force: true })
await cp(webdist, www, { recursive: true })

// 접속 화면은 localStorage 의 'orpg-server-url' 을 읽어 서버 주소를 채운다(webdist 번들에서 확인).
// 값이 이미 있으면 건드리지 않는다 — 앱에서 서버를 바꾼 사용자의 설정을 재설치가 되돌리면 안 되므로.
const indexPath = join(www, 'index.html')
let html = await readFile(indexPath, 'utf8')

if (serverUrl) {
  const seed = `    <script>
      // app.config.json 의 serverUrl — 저장된 값이 없을 때만 채운다.
      try {
        if (!localStorage.getItem('orpg-server-url')) {
          localStorage.setItem('orpg-server-url', ${JSON.stringify(serverUrl)})
        }
      } catch (e) {}
    </script>
`
  html = html.replace('  </head>', `${seed}  </head>`)
  await writeFile(indexPath, html)
  console.log(`[prepare] 서버 주소 심음: ${serverUrl}`)
} else {
  console.log('[prepare] serverUrl 이 비어 있음 — 앱 첫 화면에서 직접 입력하게 됩니다.')
  console.log('[prepare] 미리 박으려면 mobile/app.config.json 의 serverUrl 을 채우고 다시 실행하세요.')
}

// 다운로드 보정 스크립트를 통째로 끼워 넣는다. 앱에서만 켜지고 브라우저에서는 스스로 빠진다.
const downloadShim = await readFile(join(mobileRoot, 'src/android-download.js'), 'utf8')
html = html.replace('  </head>', `    <script>\n${downloadShim}    </script>\n  </head>`)
await writeFile(indexPath, html)
console.log('[prepare] 다운로드 보정 스크립트 주입')

console.log(`[prepare] ${webdist} → ${www} 복사 완료`)

// 서버가 http 인지 https 인지에 따라 안드로이드 설정이 갈린다.
//
// 앱 화면은 https://localhost 라는 origin 으로 뜬다(아래 androidScheme). 그래서 서버가 http 면
// "https 페이지가 http 를 부르는" 혼합 콘텐츠가 되어 안드로이드가 기본적으로 차단한다 — 로그인부터
// 실패한다. 막힌 걸 뚫으려면 두 가지가 같이 필요하다:
//   1) allowMixedContent  — WebView 가 https 페이지에서 http 요청을 허용
//   2) 평문 트래픽 허용     — 안드로이드 9(API 28)부터 http 자체가 기본 차단
// 둘 다 그 서버 하나에만 열어준다.
let serverHost = ''
let serverIsPlainHttp = false
if (serverUrl) {
  try {
    const parsed = new URL(serverUrl)
    serverHost = parsed.hostname
    serverIsPlainHttp = parsed.protocol === 'http:'
  } catch {
    console.error(`[prepare] serverUrl 을 주소로 해석하지 못했습니다: ${serverUrl}`)
    process.exit(1)
  }
}

// Capacitor 설정은 app.config.json 에서 파생시킨다 — 앱 이름·패키지명을 두 군데 적지 않도록.
//
// androidScheme: 'https' → 앱 안의 화면이 https://localhost 라는 정상 origin 으로 뜬다.
//   file:// 로 띄우면 origin 이 null 이라 fetch·소켓·localStorage 가 전부 막히므로 바꾸지 말 것.
const capConfig = {
  appId: cfg.appId,
  appName: cfg.appName,
  webDir: 'www',
  android: {
    allowMixedContent: serverIsPlainHttp,
  },
  server: {
    androidScheme: 'https',
  },
}
await writeFile(
  join(mobileRoot, 'capacitor.config.json'),
  JSON.stringify(capConfig, null, 2) + '\n'
)
console.log(`[prepare] capacitor.config.json 갱신 (${cfg.appId} · ${cfg.appName})`)

// 평문 허용은 이 서버 호스트 하나에만 열어준다. 앱 전체에 usesCleartextTraffic 을 켜면 모든 http
// 통신이 열리므로 그렇게 하지 않는다.
const cleartextEntry = serverIsPlainHttp
  ? `
    <!-- ${serverHost} 만 평문(http) 허용. 서버에 HTTPS 를 붙이면 app.config.json 의 serverUrl 을
         https 로 바꾸고 다시 준비하면 이 예외가 사라진다. -->
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">${serverHost}</domain>
    </domain-config>
`
  : ''

const networkSecurityConfig = `<?xml version="1.0" encoding="utf-8"?>
<!-- 자동 생성 파일 — 직접 고치지 마세요. mobile/app.config.json 의 serverUrl 을 바꾸고
     npm run prepare 를 다시 실행하면 갱신됩니다. -->
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
${cleartextEntry}</network-security-config>
`
const nscPath = join(mobileRoot, 'android/app/src/main/res/xml/network_security_config.xml')
try {
  await writeFile(nscPath, networkSecurityConfig)
  if (serverIsPlainHttp) {
    console.log(`[prepare] ⚠ ${serverHost} 평문(http) 허용 — 비밀번호가 암호화 없이 오갑니다`)
  } else {
    console.log('[prepare] 평문 예외 없음 (전부 https)')
  }
} catch (e) {
  console.warn(`[prepare] network_security_config.xml 을 쓰지 못했습니다 — android 플랫폼이 아직 없나요? (${e.code})`)
}
