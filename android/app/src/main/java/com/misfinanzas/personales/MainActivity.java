package com.misfinanzas.personales;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.misfinanzas.personales.dictado.DictadoPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DictadoPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
