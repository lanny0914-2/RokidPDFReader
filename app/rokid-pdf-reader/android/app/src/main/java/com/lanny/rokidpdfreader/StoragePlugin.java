package com.lanny.rokidpdfreader;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;

@CapacitorPlugin(name = "Storage")
public class StoragePlugin extends Plugin {

  @PluginMethod
  public void listDir(PluginCall call) {
    String path = call.getString("path");
    if (path == null || path.isEmpty()) {
      call.reject("path is required");
      return;
    }

    try {
      File dir = new File(path);
      if (!dir.exists()) {
        call.reject("Path does not exist: " + path);
        return;
      }
      if (!dir.isDirectory()) {
        call.reject("Path is not a directory: " + path);
        return;
      }

      File[] children = dir.listFiles();
      JSArray items = new JSArray();

      if (children != null) {
        for (File f : children) {
          JSObject it = new JSObject();
          it.put("name", f.getName());
          it.put("path", f.getAbsolutePath());
          it.put("isDir", f.isDirectory());
          it.put("size", f.isFile() ? f.length() : 0);
          items.put(it);
        }
      }

      JSObject ret = new JSObject();
      ret.put("items", items);
      call.resolve(ret);

    } catch (Exception e) {
      call.reject("Failed to list dir: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public void readFileBase64FromPath(PluginCall call) {
    String path = call.getString("path");
    if (path == null || path.isEmpty()) {
      call.reject("path is required");
      return;
    }

    try {
      File f = new File(path);
      if (!f.exists()) {
        call.reject("File does not exist: " + path);
        return;
      }
      if (!f.isFile()) {
        call.reject("Not a file: " + path);
        return;
      }

      // Read file bytes
      FileInputStream in = new FileInputStream(f);
      ByteArrayOutputStream out = new ByteArrayOutputStream();

      byte[] buf = new byte[8192];
      int r;
      while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
      in.close();

      byte[] bytes = out.toByteArray();
      String b64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);

      JSObject ret = new JSObject();
      ret.put("data", b64);
      ret.put("bytes", bytes.length);
      call.resolve(ret);

    } catch (Exception e) {
      call.reject("Failed to read file: " + e.getMessage(), e);
    }
  }
}
