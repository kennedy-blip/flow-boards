package com.flowboards.app.plugins;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.util.Arrays;
import java.util.List;

@CapacitorPlugin(name = "FlowFocus")
@Permission(strings = { Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.ACTIVITY_RECOGNITION })
public class FlowFocusPlugin extends Plugin implements SensorEventListener {
    private SensorManager sensorManager;
    private Sensor significantMotionSensor;
    private boolean listening = false;
    private boolean breathing = true;
    private float stillnessIntensity = 0.35f;
    private int notificationId = 5201;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("apiLevel", Build.VERSION.SDK_INT);
        result.put("sensorAvailable", getSensor() != null);
        result.put("active", listening);
        result.put("breathing", breathing);
        result.put("stillnessIntensity", stillnessIntensity);
        result.put("notificationsEnabled", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        result.put("transport", "native");
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 29 && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) {
            JSObject result = new JSObject();
            result.put("active", false);
            result.put("state", "restricted");
            result.put("reason", "ACTIVITY_RECOGNITION permission required");
            call.resolve(result);
            return;
        }
        Sensor sensor = getSensor();
        if (sensor == null) {
            JSObject result = new JSObject();
            result.put("active", false);
            result.put("state", "restricted");
            result.put("reason", "No significant-motion sensor on this device");
            call.resolve(result);
            return;
        }
        try {
            sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL);
            listening = true;
            JSObject result = new JSObject();
            result.put("active", true);
            result.put("state", "active");
            result.put("sensor", sensor.getName());
            call.resolve(result);
        } catch (SecurityException error) {
            call.reject("Motion permission was revoked", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopListening();
        call.resolve();
    }

    @PluginMethod
    public void setBreathing(PluginCall call) {
        breathing = call.getBoolean("enabled", true);
        call.resolve();
    }

    @PluginMethod
    public void setIntensity(PluginCall call) {
            stillnessIntensity = call.getDouble("intensity", 0.35).floatValue();
        JSObject data = new JSObject();
        data.put("intensity", stillnessIntensity);
        data.put("source", "native-simulator");
        notifyListeners("intensity", data);
        call.resolve();
    }

    @PluginMethod
    public void notifyPhase(PluginCall call) {
        String title = call.getString("title", "FLOW-BOARDS Do-Mode");
        String body = call.getString("body", "Your focus phase has changed.");
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            call.resolve(new JSObject().put("delivered", false).put("reason", "POST_NOTIFICATIONS permission required"));
            return;
        }
        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            call.resolve(new JSObject().put("delivered", false).put("reason", "notifications-restricted"));
            return;
        }
        ensureChannel();
        androidx.core.app.NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), "flow-focus")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
        NotificationManagerCompat.from(getContext()).notify(notificationId++, builder.build());
        call.resolve(new JSObject().put("delivered", true));
    }

    private Sensor getSensor() {
        if (sensorManager == null) sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager == null) return null;
        if (significantMotionSensor == null) significantMotionSensor = sensorManager.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION);
        return significantMotionSensor;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            android.app.NotificationChannel channel = new android.app.NotificationChannel("flow-focus", "Focus sessions", android.app.NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Pomodoro phase and stillness feedback");
            NotificationManagerCompat.from(getContext()).createNotificationChannel(channel);
        }
    }

    private void stopListening() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
        listening = false;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() == Sensor.TYPE_SIGNIFICANT_MOTION) {
            JSObject data = new JSObject();
            data.put("detected", true);
            data.put("timestamp", event.timestamp);
            data.put("source", "significant-motion");
            notifyListeners("motion", data);
            handler.postDelayed(() -> {
                JSObject still = new JSObject();
                still.put("detected", false);
                still.put("intensity", stillnessIntensity);
                still.put("source", "stillness-estimate");
                notifyListeners("motion", still);
            }, 4000);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) { }

    @Override
    protected void handleOnDestroy() {
        stopListening();
        handler.removeCallbacksAndMessages(null);
        super.handleOnDestroy();
    }
}
