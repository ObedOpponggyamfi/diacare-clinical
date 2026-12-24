package com.diacare.clinical;
import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
  private static final String HOST = "appassets.androidplatform.net";
  private static final int SAVE = 1, PICK = 2;
  private WebView web;
  private byte[] pending;
  private ValueCallback<Uri[]> picker;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    secure(true); // the clinic's own setting is applied once the records are open
    ShareProvider.clear(this);
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(10, 68, 80));
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true); // a chosen backup file arrives as a content link
    s.setSaveFormData(false);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(this), "Native");
    web.setWebViewClient(new WebViewClient() {
      // Bundled files are served from a secure origin, which the encryption functions need.
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return !String.valueOf(u.getScheme()).startsWith("http") ? null : new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        String p = u.getPath();
        String m = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "application/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
        boolean text = m.startsWith("text/") || m.endsWith("javascript");
        try { return new WebResourceResponse(m, text ? "utf-8" : null, getAssets().open("www" + p)); }
        catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0])); }
      }
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("tel".equals(u.getScheme())) launch(new Intent(Intent.ACTION_DIAL, u), "No phone app was found");
        return !HOST.equals(u.getHost());
      }
      public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picker != null) picker.onReceiveValue(null);
        picker = cb;
        try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK); }
        catch (ActivityNotFoundException e) { picker = null; return false; }
        return true;
      }
    });
    web.loadUrl("https://" + HOST + "/index.html");
  }

  void secure(boolean on) { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE); }
  void launch(final Intent i, final String missing) {
    runOnUiThread(new Runnable() { @Override public void run() {
      try { startActivity(i); } catch (ActivityNotFoundException e) { Toast.makeText(MainActivity.this, missing, Toast.LENGTH_LONG).show(); }
    }});
  }
  void saveAs(String name, byte[] data) {
    pending = data;
    try {
      startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(ShareProvider.mime(name)).putExtra(Intent.EXTRA_TITLE, name), SAVE);
    } catch (ActivityNotFoundException e) { pending = null; js("App.onSaved(false)"); }
  }
  @Override protected void onActivityResult(int req, int res, Intent d) {
    Uri u = res == RESULT_OK && d != null ? d.getData() : null;
    if (req == PICK && picker != null) { picker.onReceiveValue(u == null ? null : new Uri[]{u}); picker = null; }
    if (req == SAVE) {
      boolean ok = false;
      if (u != null && pending != null) {
        try { OutputStream o = getContentResolver().openOutputStream(u, "w"); try { o.write(pending); ok = true; } finally { o.close(); } }
        catch (Exception e) { ok = false; }
      }
      pending = null;
      js("App.onSaved(" + ok + ")");
    }
  }
  private void js(String code) { web.evaluateJavascript(code, null); }
  @Override public void onBackPressed() {
    // App is a script constant, not a window property, so ask for it by name
    web.evaluateJavascript("typeof App!=='undefined'&&App.back()", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
    });
  }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
