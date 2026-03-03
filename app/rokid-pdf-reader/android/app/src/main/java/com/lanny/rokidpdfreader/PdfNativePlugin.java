package com.lanny.rokidpdfreader;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;

@CapacitorPlugin(name = "PdfNative")
public class PdfNativePlugin extends Plugin {
  private static final String TAG = "PdfNativePlugin";
  private ParcelFileDescriptor fileDescriptor;
  private PdfRenderer pdfRenderer;

  @PluginMethod
  public synchronized void open(PluginCall call) {
    String path = call.getString("path");
    if (path == null || path.isEmpty()) {
      call.reject("path is required");
      return;
    }

    try {
      closeRenderer();

      File file = new File(path);
      if (!file.exists()) {
        call.reject("File does not exist: " + path);
        return;
      }
      if (!file.isFile()) {
        call.reject("Not a file: " + path);
        return;
      }

      fileDescriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
      pdfRenderer = new PdfRenderer(fileDescriptor);
      Log.d(TAG, "Opened PDF: " + path + " pages=" + pdfRenderer.getPageCount());

      JSObject ret = new JSObject();
      ret.put("pageCount", pdfRenderer.getPageCount());
      call.resolve(ret);
    } catch (Exception e) {
      closeRenderer();
      call.reject("Failed to open PDF: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public synchronized void renderPage(PluginCall call) {
    if (pdfRenderer == null) {
      call.reject("No PDF is open");
      return;
    }

    int pageNumber = call.getInt("page", 1);
    int maxWidth = Math.max(200, call.getInt("maxWidth", 800));
    int maxHeight = Math.max(200, call.getInt("maxHeight", 1200));
    int jpegQuality = call.getInt("jpegQuality", 72);
    jpegQuality = Math.max(35, Math.min(95, jpegQuality));

    int pageIndex = pageNumber - 1;
    if (pageIndex < 0 || pageIndex >= pdfRenderer.getPageCount()) {
      call.reject("Invalid page number: " + pageNumber);
      return;
    }

    PdfRenderer.Page page = null;
    Bitmap bitmap = null;
    ByteArrayOutputStream out = null;

    try {
      page = pdfRenderer.openPage(pageIndex);

      float scaleX = maxWidth / (float) page.getWidth();
      float scaleY = maxHeight / (float) page.getHeight();
      float fit = Math.min(scaleX, scaleY);
      if (!Float.isFinite(fit) || fit <= 0f) fit = 1f;

      int outWidth = Math.max(1, Math.round(page.getWidth() * fit));
      int outHeight = Math.max(1, Math.round(page.getHeight() * fit));

      // RGB_565 lowers memory pressure on constrained devices.
      // PdfRenderer requires ARGB_8888; RGB_565 throws IllegalArgumentException.
      bitmap = Bitmap.createBitmap(outWidth, outHeight, Bitmap.Config.ARGB_8888);
      bitmap.eraseColor(Color.WHITE);
      page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
      Log.d(TAG, "Rendered page=" + pageNumber + " size=" + outWidth + "x" + outHeight);

      out = new ByteArrayOutputStream();
      bitmap.compress(Bitmap.CompressFormat.JPEG, jpegQuality, out);
      byte[] bytes = out.toByteArray();
      String base64 = Base64.encodeToString(bytes, Base64.NO_WRAP);

      JSObject ret = new JSObject();
      ret.put("page", pageNumber);
      ret.put("width", outWidth);
      ret.put("height", outHeight);
      ret.put("data", base64);
      call.resolve(ret);
    } catch (OutOfMemoryError oom) {
      Log.e(TAG, "OOM rendering page " + pageNumber, oom);
      call.reject("Out of memory while rendering page " + pageNumber + ": " + oom.getMessage());
    } catch (Exception e) {
      Log.e(TAG, "Render failed page " + pageNumber, e);
      call.reject("Failed to render page " + pageNumber + ": " + e.getMessage(), e);
    } finally {
      if (page != null) page.close();
      if (bitmap != null) bitmap.recycle();
      if (out != null) {
        try {
          out.close();
        } catch (IOException ignored) {
        }
      }
    }
  }

  @PluginMethod
  public synchronized void close(PluginCall call) {
    closeRenderer();
    call.resolve();
  }

  @Override
  protected void handleOnDestroy() {
    closeRenderer();
    super.handleOnDestroy();
  }

  private void closeRenderer() {
    try {
      if (pdfRenderer != null) {
        pdfRenderer.close();
      }
    } catch (Exception ignored) {
    } finally {
      pdfRenderer = null;
    }

    try {
      if (fileDescriptor != null) {
        fileDescriptor.close();
      }
    } catch (Exception ignored) {
    } finally {
      fileDescriptor = null;
    }
  }
}
