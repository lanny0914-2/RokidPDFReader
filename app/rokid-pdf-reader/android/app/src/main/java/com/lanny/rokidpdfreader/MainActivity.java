package com.lanny.rokidpdfreader;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(SettingsPlugin.class);
    registerPlugin(com.lanny.rokidpdfreader.StoragePlugin.class);
    registerPlugin(com.lanny.rokidpdfreader.PdfNativePlugin.class);
    super.onCreate(savedInstanceState);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  }
  @Override
  public void onStart() {
    super.onStart();
  }

  // Opens the settings screen where the user can enable "All files access"
  public void openAllFilesAccessSettings() {
    Intent intent;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
      intent.setData(Uri.parse("package:" + getPackageName()));
    } else {
      intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
      intent.setData(Uri.parse("package:" + getPackageName()));
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    startActivity(intent);
  }
}
