package com.flowboards.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.flowboards.app.plugins.FlowFocusPlugin;
import com.flowboards.app.plugins.FlowHapticsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        registerPlugin(FlowFocusPlugin.class);
        registerPlugin(FlowHapticsPlugin.class);
    }
}
