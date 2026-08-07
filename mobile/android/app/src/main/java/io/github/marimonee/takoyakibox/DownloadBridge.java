package io.github.marimonee.takoyakibox;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * 웹 화면에서 만든 파일(채팅 로그 HTML 등)을 기기의 '다운로드' 폴더에 저장한다.
 *
 * <p>앱의 채팅 로그 저장은 Blob + URL.createObjectURL 방식인데, 안드로이드 WebView 는 blob: URL 을
 * DownloadListener 로 넘겨주지 않아 저장 버튼이 먹통이 된다. android-download.js 가 클릭을 가로채
 * blob 을 base64 로 읽어 이 클래스로 넘긴다.
 */
public class DownloadBridge {

    private final Activity activity;

    public DownloadBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void saveBase64(String base64, String filename, String mimeType) {
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            String safeName = sanitize(filename);
            String savedTo = write(safeName, mimeType, bytes);
            toast("저장했습니다 · " + savedTo);
        } catch (Exception e) {
            toast("저장 실패: " + e.getMessage());
        }
    }

    /** 경로 구분자·널문자를 걷어내 파일명으로 안전하게 만든다. 한글 파일명은 그대로 살린다. */
    private String sanitize(String name) {
        String cleaned = (name == null ? "" : name).replaceAll("[/\\\\\\x00]", "_").trim();
        if (cleaned.isEmpty()) {
            cleaned = "타코야키-" + System.currentTimeMillis() + ".html";
        }
        return cleaned;
    }

    /**
     * 안드로이드 10(Q)부터는 앱이 공용 저장소에 직접 못 쓰므로 MediaStore 를 거친다. 그 아래 버전은
     * 예전처럼 Downloads 폴더에 직접 쓴다(매니페스트의 WRITE_EXTERNAL_STORAGE 가 maxSdkVersion=28
     * 인 이유).
     */
    private String write(String filename, String mimeType, byte[] bytes) throws Exception {
        String mime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Context context = activity.getApplicationContext();
            Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            Uri item = context.getContentResolver().insert(collection, values);
            if (item == null) throw new IllegalStateException("저장 위치를 만들지 못했습니다");

            try (OutputStream out = context.getContentResolver().openOutputStream(item)) {
                if (out == null) throw new IllegalStateException("저장 스트림을 열지 못했습니다");
                out.write(bytes);
            }

            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            context.getContentResolver().update(item, values, null, null);
            return "다운로드/" + filename;
        }

        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("다운로드 폴더를 만들지 못했습니다");
        File target = new File(dir, filename);
        try (FileOutputStream out = new FileOutputStream(target)) {
            out.write(bytes);
        }
        return target.getAbsolutePath();
    }

    private void toast(final String message) {
        activity.runOnUiThread(() -> Toast.makeText(activity, message, Toast.LENGTH_SHORT).show());
    }
}
