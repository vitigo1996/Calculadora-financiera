package com.misfinanzas.personales.dictado;

import java.util.Arrays;

/**
 * Prepara la grabación antes de transcribirla: quita el zumbido grave del micrófono,
 * recorta los silencios del inicio y del final y ajusta el volumen.
 */
final class LimpiezaAudio {

    static final int FRECUENCIA = 16000;
    private static final int MUESTRAS_MARCO = FRECUENCIA / 50;          // 20 ms
    private static final int MARGEN = FRECUENCIA * 3 / 10;              // 0,3 s antes y después de la voz
    private static final float PICO_OBJETIVO = 0.9f;
    private static final float GANANCIA_MAXIMA = 8f;

    private LimpiezaAudio() {}

    static float[] limpiar(float[] audio) {
        if (audio.length == 0) return audio;
        float[] filtrado = pasaAltos(audio);
        float[] recortado = recortarSilencios(filtrado);
        normalizar(recortado);
        return recortado;
    }

    /** Filtro pasa-altos de ~80 Hz: quita el componente continuo y el zumbido grave del micrófono. */
    private static float[] pasaAltos(float[] x) {
        final double rc = 1.0 / (2 * Math.PI * 80);
        final double dt = 1.0 / FRECUENCIA;
        final float a = (float) (rc / (rc + dt));
        float[] y = new float[x.length];
        float previoX = x[0];
        float previoY = 0f;
        for (int i = 0; i < x.length; i++) {
            float v = a * (previoY + x[i] - previoX);
            y[i] = v;
            previoY = v;
            previoX = x[i];
        }
        return y;
    }

    /** Deja la parte con voz más un margen; si no se distingue la voz, devuelve todo. */
    private static float[] recortarSilencios(float[] x) {
        int marcos = x.length / MUESTRAS_MARCO;
        if (marcos < 5) return x;
        float[] energia = new float[marcos];
        for (int m = 0; m < marcos; m++) {
            double suma = 0;
            for (int i = m * MUESTRAS_MARCO; i < (m + 1) * MUESTRAS_MARCO; i++) suma += x[i] * x[i];
            energia[m] = (float) Math.sqrt(suma / MUESTRAS_MARCO);
        }
        // Ruido de fondo: el 10 % más bajo de los marcos
        float[] ordenada = energia.clone();
        Arrays.sort(ordenada);
        float ruido = ordenada[marcos / 10];
        float umbral = Math.max(0.008f, ruido * 3f);
        int primero = -1;
        int ultimo = -1;
        for (int m = 0; m < marcos; m++) {
            if (energia[m] > umbral) {
                if (primero < 0) primero = m;
                ultimo = m;
            }
        }
        if (primero < 0) return x;
        int inicio = Math.max(0, primero * MUESTRAS_MARCO - MARGEN);
        int fin = Math.min(x.length, (ultimo + 1) * MUESTRAS_MARCO + MARGEN);
        return Arrays.copyOfRange(x, inicio, fin);
    }

    /** Sube el volumen de una voz baja (con un límite, para no amplificar solo ruido). */
    private static void normalizar(float[] x) {
        // Pico sin contar golpes sueltos: el valor que supera el 99,9 % de las muestras
        float[] absolutos = new float[x.length];
        for (int i = 0; i < x.length; i++) absolutos[i] = Math.abs(x[i]);
        Arrays.sort(absolutos);
        float pico = absolutos[Math.min(x.length - 1, (int) (x.length * 0.999))];
        if (pico <= 0f) return;
        float ganancia = Math.min(GANANCIA_MAXIMA, PICO_OBJETIVO / pico);
        for (int i = 0; i < x.length; i++) x[i] = Math.max(-1f, Math.min(1f, x[i] * ganancia));
    }
}
