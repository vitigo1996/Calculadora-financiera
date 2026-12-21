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

    /** Transcribe audio mono 16 kHz (valores entre -1 y 1) con el modelo completo. Devuelve el texto en UTF-8 o null si falla. */
    static native byte[] transcribir(long contexto, float[] audio, int hilos, String prompt);
}
