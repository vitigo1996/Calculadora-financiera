// =============================================================
// Puente JNI entre Whisper.java y whisper.cpp.
// Carga el modelo y transcribe audio PCM mono 16 kHz en español.
// =============================================================
#include <jni.h>
#include <cmath>
#include <string>
#include "whisper.h"

extern "C" JNIEXPORT jlong JNICALL
Java_com_misfinanzas_personales_dictado_Whisper_iniciar(JNIEnv *env, jclass, jstring ruta) {
    const char *r = env->GetStringUTFChars(ruta, nullptr);
    whisper_context_params cp = whisper_context_default_params();
    cp.use_gpu = false;
    whisper_context *ctx = whisper_init_from_file_with_params(r, cp);
    env->ReleaseStringUTFChars(ruta, r);
    return reinterpret_cast<jlong>(ctx);
}

extern "C" JNIEXPORT void JNICALL
Java_com_misfinanzas_personales_dictado_Whisper_liberar(JNIEnv *, jclass, jlong ptr) {
    if (ptr != 0) whisper_free(reinterpret_cast<whisper_context *>(ptr));
}

// Devuelve el texto en UTF-8 (bytes) o null si la transcripción falla.
extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_misfinanzas_personales_dictado_Whisper_transcribir(
        JNIEnv *env, jclass, jlong ptr, jfloatArray audio, jint hilos, jstring prompt, jboolean rapido) {
    auto *ctx = reinterpret_cast<whisper_context *>(ptr);
    if (ctx == nullptr) return nullptr;

    std::string textoPrompt;
    if (prompt != nullptr) {
        const char *p = env->GetStringUTFChars(prompt, nullptr);
        textoPrompt = p;
        env->ReleaseStringUTFChars(prompt, p);
    }

    // Búsqueda con 5 alternativas: algo más lenta pero más precisa que la voraz
    whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_BEAM_SEARCH);
    params.beam_search.beam_size = 5;
    params.n_threads = hilos;
    params.language = "es";
    params.translate = false;
    params.no_context = true;
    params.no_timestamps = true;
    params.single_segment = true;
    params.print_special = false;
    params.print_progress = false;
    params.print_realtime = false;
    params.print_timestamps = false;
    params.suppress_blank = true;
    params.initial_prompt = textoPrompt.empty() ? nullptr : textoPrompt.c_str();

    const jsize n = env->GetArrayLength(audio);
    // Rápido: el codificador procesa solo la duración del audio (más un margen) y no 30 s completos
    if (rapido) {
        const int contexto = static_cast<int>(std::ceil(n / 16000.0 * 50 * 1.2)) + 64;
        params.audio_ctx = contexto < 1500 ? contexto : 1500;
    }
    jfloat *muestras = env->GetFloatArrayElements(audio, nullptr);
    const int rc = whisper_full(ctx, params, muestras, n);
    env->ReleaseFloatArrayElements(audio, muestras, JNI_ABORT);
    if (rc != 0) return nullptr;

    std::string texto;
    const int segmentos = whisper_full_n_segments(ctx);
    for (int i = 0; i < segmentos; ++i) texto += whisper_full_get_segment_text(ctx, i);

    jbyteArray salida = env->NewByteArray(static_cast<jsize>(texto.size()));
    env->SetByteArrayRegion(salida, 0, static_cast<jsize>(texto.size()),
                            reinterpret_cast<const jbyte *>(texto.data()));
    return salida;
}
