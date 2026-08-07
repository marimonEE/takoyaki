// 안드로이드 앱에서만 동작하는 다운로드 보정.
//
// 왜 필요한가: 채팅 로그 저장은 Blob 을 만들어 URL.createObjectURL 로 <a download> 를 누르는 방식이다
// (webdist 의 Chat 번들에서 확인). 안드로이드 WebView 는 blob: URL 을 DownloadListener 로 넘겨주지
// 않아서, 앱에서는 저장 버튼을 눌러도 아무 일도 일어나지 않는다. 그래서 클릭을 가로채 blob 을 직접
// 읽고 네이티브로 넘긴다.
//
// 브라우저에는 window.TacoyakiDownload 가 없으므로 이 파일은 통째로 무시된다 — 웹판 동작에 영향 없음.
(function () {
  var bridge = window.TacoyakiDownload
  if (!bridge) return

  function filenameOf(a, blob) {
    var name = (a.getAttribute('download') || '').trim()
    if (name) return name
    var ext = blob && blob.type && blob.type.indexOf('html') >= 0 ? 'html' : 'bin'
    return '타코야키-' + Date.now() + '.' + ext
  }

  function save(blob, name) {
    var reader = new FileReader()
    reader.onload = function () {
      // dataURL = "data:<mime>;base64,<데이터>" — 콤마 뒤만 넘긴다.
      var result = String(reader.result || '')
      var comma = result.indexOf(',')
      if (comma < 0) return
      try {
        bridge.saveBase64(result.slice(comma + 1), name, blob.type || 'application/octet-stream')
      } catch (e) {
        console.error('[android-download] 저장 실패', e)
      }
    }
    reader.onerror = function () {
      console.error('[android-download] blob 을 읽지 못했습니다')
    }
    reader.readAsDataURL(blob)
  }

  // 캡처 단계에서 잡아야 앱의 자체 클릭 핸들러보다 먼저 가로챌 수 있다.
  document.addEventListener(
    'click',
    function (ev) {
      var a = ev.target && ev.target.closest && ev.target.closest('a[download]')
      if (!a) return
      var href = a.getAttribute('href') || ''
      if (href.indexOf('blob:') !== 0 && href.indexOf('data:') !== 0) return // http(s) 는 네이티브가 처리

      ev.preventDefault()
      ev.stopPropagation()

      fetch(href)
        .then(function (r) {
          return r.blob()
        })
        .then(function (blob) {
          save(blob, filenameOf(a, blob))
        })
        .catch(function (e) {
          console.error('[android-download] 가져오기 실패', e)
        })
    },
    true
  )
})()
