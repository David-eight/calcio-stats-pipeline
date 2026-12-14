package it.calciostats.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
  private WebView web;

  /* NB-27: ponte per salvare i PDF creati nell'app (guida asta, report). Solo PDF, solo nella cartella Download. */
  public class NativeBridge {
    @JavascriptInterface public String savePdf(String b64, String name) {
      try {
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        if (data.length < 5 || data[0] != '%' || data[1] != 'P' || data[2] != 'D' || data[3] != 'F') return "PDF non valido";
        String safe = (name == null ? "documento.pdf" : name).replaceAll("[^A-Za-z0-9._-]", "_");
        if (!safe.toLowerCase().endsWith(".pdf")) safe = safe + ".pdf";
        if (Build.VERSION.SDK_INT >= 29) {
          ContentResolver cr = getContentResolver();
          ContentValues v = new ContentValues();
          v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
          v.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
          v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CalcioStats");
          final Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
          if (uri == null) return "Salvataggio non riuscito";
          OutputStream os = cr.openOutputStream(uri);
          os.write(data); os.close();
          runOnUiThread(() -> {
            Toast.makeText(MainActivity.this, "PDF salvato in Download/CalcioStats", Toast.LENGTH_LONG).show();
            try {
              Intent s = new Intent(Intent.ACTION_SEND);
              s.setType("application/pdf");
              s.putExtra(Intent.EXTRA_STREAM, uri);
              s.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              startActivity(Intent.createChooser(s, "Condividi o apri il PDF"));
            } catch (Exception e) { }
          });
          return "PDF salvato in Download/CalcioStats/" + safe;
        } else {
          File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
          if (dir == null) return "Memoria non disponibile";
          dir.mkdirs();
          File f = new File(dir, safe);
          FileOutputStream os = new FileOutputStream(f);
          os.write(data); os.close();
          runOnUiThread(() -> Toast.makeText(MainActivity.this, "PDF salvato: " + f.getAbsolutePath(), Toast.LENGTH_LONG).show());
          return "PDF salvato in " + f.getAbsolutePath();
        }
      } catch (Exception e) {
        return "Salvataggio non riuscito: " + e.getMessage();
      }
    }
  }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(true);
    web.setBackgroundColor(0xFF1C2431);
    web.setWebViewClient(new WebViewClient());
    web.setWebChromeClient(new WebChromeClient());
    web.addJavascriptInterface(new NativeBridge(), "CalcioNative");
    setContentView(web);
    if (b != null) web.restoreState(b); else web.loadUrl("file:///android_asset/www/index.html");
  }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
