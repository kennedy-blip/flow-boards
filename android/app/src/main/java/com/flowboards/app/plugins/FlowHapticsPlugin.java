package com.flowboards.app.plugins;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import org.json.JSONException;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FlowHaptics")
public class FlowHapticsPlugin extends Plugin {
    private Vibrator vibrator() {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager manager = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager == null ? null : manager.getDefaultVibrator();
        }
        return (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void available(PluginCall call) {
        Vibrator vibrator = vibrator();
        call.resolve(new JSObject().put("available", vibrator != null && vibrator.hasVibrator()));
    }

    @PluginMethod
    public void tick(PluginCall call) {
        long duration = call.getLong("duration", 12L);
        int amplitude = call.getInt("amplitude", 90);
        Vibrator vibrator = vibrator();
        if (vibrator == null || !vibrator.hasVibrator()) {
            call.reject("No vibrator available");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createOneShot(duration, Math.max(1, Math.min(255, amplitude))));
        else vibrator.vibrate(duration);
        call.resolve(new JSObject().put("delivered", true));
    }

    @PluginMethod
    public void pattern(PluginCall call) {
        JSArray input = call.getArray("pattern");
        if (input == null || input.length() == 0) { call.reject("pattern is required"); return; }
        long[] pattern = new long[input.length()];
        try {
            for (int index = 0; index < input.length(); index++) pattern[index] = input.getLong(index);
        } catch (JSONException error) {
            call.reject("Invalid vibration pattern");
            return;
        }
        Vibrator vibrator = vibrator();
        if (vibrator == null || !vibrator.hasVibrator()) { call.reject("No vibrator available"); return; }
        if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
        else vibrator.vibrate(pattern, -1);
        call.resolve(new JSObject().put("delivered", true));
    }

    @PluginMethod
    public void syncDone(PluginCall call) {
        Vibrator vibrator = vibrator();
        if (vibrator == null || !vibrator.hasVibrator()) { call.reject("No vibrator available"); return; }
        long[] pattern = { 0, 18, 45, 28 };
        if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
        else vibrator.vibrate(pattern, -1);
        call.resolve(new JSObject().put("delivered", true));
    }
}
