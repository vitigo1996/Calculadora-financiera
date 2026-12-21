package com.misfinanzas.personales.dictado;

/** Acceso nativo a whisper.cpp (libdictado.so). */
final class Whisper {
    static {
        System.loadLibrary("dictado");
    }

    private Whisper() {}

    /** Carga el modelo y devuelve el contexto, o 0 si falla. */
    static native long iniciar(String rutaModelo);

    static native void liberar(long contexto);

    /**
     * Transcribe audio mono 16 kHz (valores entre -1 y 1). Devuelve el texto en UTF-8 o null si falla.
     * Con {@code rapido} procesa solo la duración del audio: unas 2,5 veces más rápido, algo menos preciso.
     */
    static native byte[] transcribir(long contexto, float[] audio, int hilos, String prompt, boolean rapido);
}
