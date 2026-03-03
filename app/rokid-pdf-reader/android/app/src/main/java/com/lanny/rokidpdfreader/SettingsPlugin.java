package com.lanny.rokidpdfreader;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;

@CapacitorPlugin(name = "Settings")
public class SettingsPlugin extends Plugin {

  @PluginMethod
  public void openAllFilesAccess(PluginCall call) {
    ((MainActivity) getActivity()).openAllFilesAccessSettings();
    call.resolve();
  }
}
