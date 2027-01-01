"""Chỉnh dự án Android do Capacitor sinh ra: cho phép http trong mạng nội bộ, giữ màn hình sáng,
đặt số phiên bản, tên ứng dụng và khóa ký. Chạy sau `cap sync`."""
import re, sys, pathlib, os

ver, code = sys.argv[1], sys.argv[2]
JAVA_UPDATER = r'''package vn.namlinh.digitalshop;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Tải APK mới ngay trong ứng dụng rồi mở trình cài đặt của Android (không nhảy ra trình duyệt). */
public class DsUpdater {
    private final Activity act;
    private final WebView web;
    private volatile boolean busy = false;
    private File pending = null;

    public DsUpdater(Activity a, WebView w) { act = a; web = w; }

    private void js(final String code) { act.runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(code, null); } }); }
    private void state(String st, String msg) { js("window.dsApkState&&window.dsApkState(" + q(st) + "," + q(msg) + ")"); }
    private static String q(String s) { return "'" + (s == null ? "" : s.replace("\\", "\\\\").replace("'", "\\'").replace("\r", " ").replace("\n", " ")) + "'"; }

    @JavascriptInterface
    public boolean available() { return true; }

    /** Dò máy chủ cùng mạng: quét dải /24 của wifi trên cổng máy chủ, hỏi /api/hello; trả danh sách qua window.dsScanResult. */
    @JavascriptInterface
    public void scan(final int port, final String ident) {
        new Thread(new Runnable() { public void run() {
            final java.util.List<String> found = java.util.Collections.synchronizedList(new java.util.ArrayList<String>());
            try {
                String ip = localIp();
                if (ip != null) {
                    final String pre = ip.substring(0, ip.lastIndexOf('.') + 1);
                    java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(48);
                    for (int i = 1; i <= 254; i++) {
                        final String host = pre + i;
                        pool.execute(new Runnable() { public void run() {
                            try {
                                HttpURLConnection c = (HttpURLConnection) new URL("http://" + host + ":" + port + "/api/hello").openConnection();
                                c.setConnectTimeout(700); c.setReadTimeout(900); c.setUseCaches(false);
                                if (c.getResponseCode() == 200) {
                                    InputStream in = c.getInputStream();
                                    byte[] buf = new byte[512]; int n = in.read(buf);
                                    in.close();
                                    if (n > 0) {
                                        String b = new String(buf, 0, n, "UTF-8").trim();
                                        if (b.startsWith("{") && b.contains("\"app\":\"" + ident + "\"")) found.add("{\"ip\":\"" + host + "\",\"port\":" + port + ",\"hello\":" + b + "}");
                                    }
                                }
                            } catch (Exception e) { }
                        } });
                    }
                    pool.shutdown();
                    pool.awaitTermination(15, java.util.concurrent.TimeUnit.SECONDS);
                }
            } catch (Exception e) { }
            StringBuilder sb = new StringBuilder("[");
            synchronized (found) { for (int i = 0; i < found.size(); i++) { if (i > 0) sb.append(","); sb.append(found.get(i)); } }
            sb.append("]");
            js("window.dsScanResult&&window.dsScanResult(" + q(sb.toString()) + ")");
        } }).start();
    }

    private static String localIp() {
        String any = null;
        try {
            for (java.util.Enumeration<java.net.NetworkInterface> e = java.net.NetworkInterface.getNetworkInterfaces(); e.hasMoreElements();) {
                java.net.NetworkInterface ni = e.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (java.util.Enumeration<java.net.InetAddress> a = ni.getInetAddresses(); a.hasMoreElements();) {
                    java.net.InetAddress ad = a.nextElement();
                    if (ad instanceof java.net.Inet4Address && ad.isSiteLocalAddress()) {
                        if (ni.getName().startsWith("wlan")) return ad.getHostAddress();
                        if (any == null) any = ad.getHostAddress();
                    }
                }
            }
        } catch (Exception e) { }
        return any;
    }

    /** Tải và cài. Lần đầu Android hỏi cho phép "cài ứng dụng không rõ nguồn" cho Digital Shop. */
    @JavascriptInterface
    public void install(final String url) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() { public void run() {
            try {
                File dir = new File(act.getCacheDir(), "apk");
                dir.mkdirs();
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) f.delete();
                File out = new File(dir, "DigitalShop-update.apk");
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(true);
                int code = c.getResponseCode();
                if (code != 200) { state("error", "Máy chủ tải trả về mã " + code); return; }
                long total = c.getContentLengthLong(), got = 0; int last = -1;
                InputStream in = c.getInputStream();
                FileOutputStream fo = new FileOutputStream(out);
                byte[] buf = new byte[32768]; int n;
                while ((n = in.read(buf)) > 0) {
                    fo.write(buf, 0, n); got += n;
                    if (total > 0) { int pct = (int) (got * 100 / total); if (pct != last) { last = pct; js("window.dsApkProgress&&window.dsApkProgress(" + pct + ")"); } }
                }
                fo.close(); in.close();
                if (got < 100000) { state("error", "File tải về bị thiếu"); return; }
                pending = out;
                launch();
            } catch (Exception e) {
                state("error", "Không tải được: " + e.getMessage());
            } finally { busy = false; }
        } }).start();
    }

    /** Gọi lại sau khi người dùng đã cho phép cài từ nguồn này. */
    @JavascriptInterface
    public void retryInstall() { if (pending != null && pending.exists()) launch(); else state("error", "Chưa có file, hãy bấm tải lại"); }

    /* ---------- Bài đăng Facebook: phần mềm chỉ soạn sẵn, chủ quán tự đăng ---------- */
    private static String fbName(String n) {
        String s = n == null ? "" : n.replaceAll("[^A-Za-z0-9._-]", "_");
        if (s.length() == 0) s = "bai-dang";
        if (!s.toLowerCase().endsWith(".jpg")) s = s + ".jpg";
        return s;
    }

    /** Chép nội dung vào bộ nhớ tạm rồi mở bảng chia sẻ ảnh để chủ quán chọn Facebook / Meta Business Suite. */
    @JavascriptInterface
    public void fbShare(final String b64, final String text, final String name) {
        act.runOnUiThread(new Runnable() { public void run() {
            try {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) act.getSystemService(android.content.Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("Bài đăng", text == null ? "" : text));
                File dir = new File(act.getCacheDir(), "fb");
                dir.mkdirs();
                File f = new File(dir, fbName(name));
                FileOutputStream o = new FileOutputStream(f);
                o.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT));
                o.close();
                Uri u = FileProvider.getUriForFile(act, act.getPackageName() + ".fileprovider", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("image/jpeg");
                i.putExtra(Intent.EXTRA_STREAM, u);
                i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                i.setClipData(android.content.ClipData.newRawUri("", u));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent c = Intent.createChooser(i, "Đăng lên Facebook");
                c.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(c);
                js("window.dsFbState&&window.dsFbState('shared','')");
            } catch (Exception e) { js("window.dsFbState&&window.dsFbState('error'," + q("Không mở được bảng chia sẻ: " + e.getMessage()) + ")"); }
        } });
    }

    /** Lưu ảnh bài đăng vào thư mục Ảnh (Pictures/Digital Shop). Android 9 trở xuống: báo để chuyển sang chia sẻ. */
    @JavascriptInterface
    public void fbSave(final String b64, final String name) {
        new Thread(new Runnable() { public void run() {
            try {
                if (Build.VERSION.SDK_INT < 29) { js("window.dsFbState&&window.dsFbState('nosave','')"); return; }
                byte[] data = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, fbName(name));
                v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/Digital Shop");
                Uri u = act.getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new Exception("không tạo được file");
                java.io.OutputStream o = act.getContentResolver().openOutputStream(u);
                o.write(data);
                o.close();
                js("window.dsFbState&&window.dsFbState('saved'," + q("Đã lưu ảnh vào thư mục Ảnh/Digital Shop") + ")");
            } catch (Exception e) { js("window.dsFbState&&window.dsFbState('error'," + q("Không lưu được ảnh: " + e.getMessage()) + ")"); }
        } }).start();
    }

    /** Mở fanpage trong ứng dụng Facebook hoặc trình duyệt. Chỉ nhận địa chỉ https của Facebook. */
    @JavascriptInterface
    public void fbOpen(final String url) {
        try {
            Uri u = Uri.parse(url == null ? "" : url);
            String h = u.getHost() == null ? "" : u.getHost().toLowerCase();
            boolean ok = "https".equals(u.getScheme()) && (h.equals("facebook.com") || h.endsWith(".facebook.com") || h.equals("fb.com") || h.endsWith(".fb.com") || h.equals("fb.me"));
            if (!ok) { js("window.dsFbState&&window.dsFbState('error','Link fanpage không hợp lệ')"); return; }
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Exception e) { js("window.dsFbState&&window.dsFbState('error'," + q("Không mở được Facebook: " + e.getMessage()) + ")"); }
    }

    private void launch() {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
                state("permission", "Cần cho phép Digital Shop cài ứng dụng");
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(s);
                return;
            }
            Uri u = FileProvider.getUriForFile(act, act.getPackageName() + ".fileprovider", pending);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            state("installing", "Đang mở trình cài đặt");
        } catch (Exception e) { state("error", "Không mở được trình cài đặt: " + e.getMessage()); }
    }
}
'''
root = pathlib.Path("android")

# 1. Manifest: http trong mạng nội bộ (máy chủ Digital Shop chạy http), hướng màn hình theo máy
mf = root / "app/src/main/AndroidManifest.xml"
s = mf.read_text(encoding="utf-8")
if "usesCleartextTraffic" not in s:
    s = s.replace("<application", '<application\n        android:usesCleartextTraffic="true"', 1)
mf.write_text(s, encoding="utf-8")

# 2. Giữ màn hình sáng khi đang mở (quầy bán hàng và màn hình khách không được tự tắt)
for j in (root / "app/src/main/java").rglob("MainActivity.java"):
    t = j.read_text(encoding="utf-8")
    if "FLAG_KEEP_SCREEN_ON" not in t:
        t = t.replace("import com.getcapacitor.BridgeActivity;", "import android.content.Intent;\nimport android.net.Uri;\nimport android.os.Bundle;\nimport android.view.WindowManager;\nimport android.webkit.DownloadListener;\nimport com.getcapacitor.BridgeActivity;", 1)
        t = re.sub(r"public class MainActivity extends BridgeActivity \{\s*\}",
                   "public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);\n        // cập nhật ứng dụng ngay trong app: tải APK và mở trình cài đặt của Android\n        this.bridge.getWebView().addJavascriptInterface(new DsUpdater(this, this.bridge.getWebView()), \"DSUpdater\");\n        // bấm liên kết tải .apk: chuyển cho trình duyệt hệ thống tải về (WebView mặc định không tải file)\n        this.bridge.getWebView().setDownloadListener(new DownloadListener() {\n            @Override\n            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {\n                try {\n                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));\n                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n                    startActivity(i);\n                } catch (Exception e) { }\n            }\n        });\n    }\n}", t, count=1)
        j.write_text(t, encoding="utf-8")

# 2b. Cập nhật trong ứng dụng: quyền cài gói, lớp DsUpdater, và cho FileProvider của Capacitor đọc thư mục cache
if "REQUEST_INSTALL_PACKAGES" not in mf.read_text(encoding="utf-8"):
    m = mf.read_text(encoding="utf-8")
    m = m.replace("<application", '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application', 1)
    mf.write_text(m, encoding="utf-8")
for j in (root / "app/src/main/java").rglob("MainActivity.java"):
    (j.parent / "DsUpdater.java").write_text(JAVA_UPDATER, encoding="utf-8")
fp = root / "app/src/main/res/xml/file_paths.xml"
fp.parent.mkdir(parents=True, exist_ok=True)
fp.write_text('<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <external-path name="my_images" path="." />\n    <cache-path name="my_cache_images" path="." />\n</paths>\n', encoding="utf-8")

# 3. build.gradle: phiên bản + khóa ký
g = root / "app/build.gradle"
t = g.read_text(encoding="utf-8")
t = re.sub(r"versionCode \d+", "versionCode " + code, t, count=1)
t = re.sub(r'versionName "[^"]*"', 'versionName "' + ver + '"', t, count=1)
if os.environ.get("KEYSTORE_FILE") and "signingConfigs" not in t:
    sign = '''    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_FILE"))
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
'''
    t = t.replace("    buildTypes {", sign + "    buildTypes {", 1)
    t = re.sub(r"(buildTypes \{\s*release \{)", r"\1\n            signingConfig signingConfigs.release", t, count=1)
g.write_text(t, encoding="utf-8")

# 4. Tên hiển thị
sx = root / "app/src/main/res/values/strings.xml"
x = sx.read_text(encoding="utf-8")
x = re.sub(r"(<string name=\"app_name\">)[^<]*(</string>)", r"\1Digital Shop\2", x)
x = re.sub(r"(<string name=\"title_activity_main\">)[^<]*(</string>)", r"\1Digital Shop\2", x)
sx.write_text(x, encoding="utf-8")
# 5. Biểu tượng ứng dụng: dùng cùng hình với bản Windows (installer/icon.png), đã dựng sẵn trong android/icons/res
import shutil
res = root / "app/src/main/res"
for d in res.glob("mipmap-*"):
    for n in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png", "ic_launcher.webp", "ic_launcher_round.webp", "ic_launcher_foreground.webp"):
        (d / n).unlink(missing_ok=True)
for d in res.glob("drawable*"):
    for n in ("ic_launcher_foreground.xml", "ic_launcher_background.xml"):
        (d / n).unlink(missing_ok=True)
shutil.copytree(pathlib.Path("icons/res"), res, dirs_exist_ok=True)
print("Đã chỉnh dự án Android: phiên bản", ver, "mã", code)
