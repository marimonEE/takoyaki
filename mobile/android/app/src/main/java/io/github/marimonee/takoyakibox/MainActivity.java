package io.github.marimonee.takoyakibox;

import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 웹 화면에서 만든 파일을 기기에 저장할 수 있게 하는 통로.
        // (화면 로딩·소켓·이미지 업로드는 Capacitor 가 이미 처리한다 — Bridge.java 에서
        //  DOM 저장소·자바스크립트·미디어 자동재생·파일 선택기가 모두 켜져 있음.)
        WebView webView = getBridge().getWebView();
        webView.addJavascriptInterface(new DownloadBridge(this), "TacoyakiDownload");
    }
}
