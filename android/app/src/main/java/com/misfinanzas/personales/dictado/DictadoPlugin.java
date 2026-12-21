package com.misfinanzas.personales.dictado;

import android.Manifest;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.SystemClock;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Dictado sin conexión: graba la voz y la transcribe en el teléfono con Whisper.
 * El modelo de voz se descarga una sola vez y queda guardado en la app.
 */
@CapacitorPlugin(
    name = "Dictado",
    permissions = @Permission(alias = "microfono", strings = { Manifest.permission.RECORD_AUDIO })
)
public class DictadoPlugin extends Plugin {

    // Whisper small (multilingüe, se usa en español), cuantizado: 190 MB
    private static final String URL_MODELO =
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin";
    private static final String NOMBRE_MODELO = "ggml-small-q5_1.bin";
    private static final String SHA256_MODELO = "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb";

    private static final int FRECUENCIA = 16000;
    private static final int MUESTRAS_MARCO = FRECUENCIA / 10;   // 100 ms
    private static final int MARCOS_SILENCIO_FINAL = 15;         // 1,5 s de silencio tras hablar
    private static final int MARCOS_SIN_VOZ = 80;                // 8 s sin hablar
    private static final int DURACION_MAXIMA_S = 30;

    private static final Object CANDADO_MODELO = new Object();
    private static long contexto = 0;

    private final ExecutorService hiloDictado = Executors.newSingleThreadExecutor();
    private final ExecutorService hiloCarga = Executors.newSingleThreadExecutor();
    private final ExecutorService hiloDescarga = Executors.newSingleThreadExecutor();

    // Último dictado, para transcribirlo otra vez si no se entendió bien
    private volatile float[] ultimoAudio = null;
    private volatile String ultimoPrompt = null;
    private volatile boolean enCurso = false;
    private volatile boolean detenerSolicitado = false;
    private volatile boolean cancelado = false;

    // ---------- Métodos expuestos a la app ----------

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("compatible", cpuCompatible());
        r.put("modeloListo", archivoModelo().exists());
        call.resolve(r);
    }

    @PluginMethod
    public void descargarModelo(PluginCall call) {
        hiloDescarga.execute(() -> {
            try {
                descargar();
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo descargar el modelo de voz. Revisa tu conexión e inténtalo de nuevo.");
            }
        });
    }

    @PluginMethod
    public void dictar(PluginCall call) {
        if (getPermissionState("microfono") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfono", call, "permisoMicrofono");
            return;
        }
        iniciarDictado(call);
    }

    @PermissionCallback
    private void permisoMicrofono(PluginCall call) {
        if (getPermissionState("microfono") == PermissionState.GRANTED) {
            iniciarDictado(call);
        } else {
            call.reject("Permite el acceso al micrófono para poder dictar.");
        }
    }

    /** Transcribe de nuevo el último dictado con el modelo completo (más lento y preciso): otra versión para comparar. */
    @PluginMethod
    public void otraVersion(PluginCall call) {
        final float[] audio = ultimoAudio;
        final String prompt = ultimoPrompt;
        if (audio == null || enCurso) {
            resolverTexto(call, "");
            return;
        }
        enCurso = true;
        hiloDictado.execute(() -> {
            try {
                notificarEstado("transcribiendo");
                long ctx = contextoModelo();
                byte[] bytes;
                synchronized (CANDADO_MODELO) {
                    bytes = ctx == 0 ? null : Whisper.transcribir(ctx, audio, hilos(), prompt, false);
                }
                resolverTexto(call, bytes == null ? "" : new String(bytes, StandardCharsets.UTF_8).trim());
            } finally {
                enCurso = false;
            }
        });
    }

    /** Termina la grabación y transcribe lo dicho hasta ahora. */
    @PluginMethod
    public void detener(PluginCall call) {
        detenerSolicitado = true;
        call.resolve();
    }

    /** Termina la grabación sin transcribir. */
    @PluginMethod
    public void cancelar(PluginCall call) {
        cancelado = true;
        call.resolve();
    }

    // ---------- Dictado ----------

    private void iniciarDictado(PluginCall call) {
        if (!cpuCompatible()) {
            call.reject("Este teléfono no es compatible con el dictado sin conexión.");
            return;
        }
        if (!archivoModelo().exists()) {
            call.reject("Falta descargar el modelo de voz.");
            return;
        }
        if (enCurso) {
            call.reject("Ya hay un dictado en curso.");
            return;
        }
        enCurso = true;
        detenerSolicitado = false;
        cancelado = false;
        final String prompt = call.getString("prompt", "");

        // El modelo se carga mientras se graba para no demorar la respuesta.
        final Future<Long> carga = hiloCarga.submit(this::contextoModelo);

        hiloDictado.execute(() -> {
            try {
                float[] audio = grabar();
                ultimoAudio = null;
                if (cancelado || audio.length == 0) {
                    resolverTexto(call, "");
                    return;
                }
                notificarEstado("transcribiendo");
                audio = LimpiezaAudio.limpiar(audio);
                ultimoAudio = audio;
                ultimoPrompt = prompt;
                long ctx = carga.get();
                if (ctx == 0) {
                    call.reject("No se pudo cargar el modelo de voz.");
                    return;
                }
                byte[] bytes;
                synchronized (CANDADO_MODELO) {
                    bytes = Whisper.transcribir(ctx, audio, hilos(), prompt, true);
                }
                if (bytes == null) {
                    call.reject("No se pudo transcribir el dictado.");
                    return;
                }
                resolverTexto(call, cancelado ? "" : new String(bytes, StandardCharsets.UTF_8).trim());
            } catch (SecurityException e) {
                call.reject("Permite el acceso al micrófono para poder dictar.");
            } catch (Exception e) {
                call.reject("No se pudo usar el micrófono.");
            } finally {
                enCurso = false;
            }
        });
    }

    /** Graba hasta un silencio tras hablar, hasta que se pida detener o hasta 30 s. Vacío si no se habló. */
    private float[] grabar() throws IOException {
        int minimo = AudioRecord.getMinBufferSize(FRECUENCIA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord grabadora = new AudioRecord(
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            FRECUENCIA,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            Math.max(minimo, FRECUENCIA)
        );
        if (grabadora.getState() != AudioRecord.STATE_INITIALIZED) {
            grabadora.release();
            throw new IOException("Micrófono no disponible");
        }

        float[] audio = new float[FRECUENCIA * DURACION_MAXIMA_S];
        short[] marco = new short[MUESTRAS_MARCO];
        int total = 0;
        int marcos = 0;
        int marcosSilencio = 0;
        boolean hablo = false;
        float ruido = -1f;

        try {
            grabadora.startRecording();
            notificarEstado("grabando");
            while (!detenerSolicitado && !cancelado && total + MUESTRAS_MARCO <= audio.length) {
                int leidas = grabadora.read(marco, 0, MUESTRAS_MARCO);
                if (leidas <= 0) break;
                double suma = 0;
                for (int i = 0; i < leidas; i++) {
                    float v = marco[i] / 32768f;
                    audio[total + i] = v;
                    suma += v * v;
                }
                total += leidas;
                marcos++;

                // Nivel de ruido de fondo: baja rápido y sube despacio.
                float rms = (float) Math.sqrt(suma / leidas);
                if (ruido < 0 || rms < ruido) ruido = rms;
                else ruido = ruido * 0.995f + rms * 0.005f;
                boolean voz = marcos > 2 && rms > Math.max(0.012f, ruido * 2.5f);

                if (voz) {
                    hablo = true;
                    marcosSilencio = 0;
                } else if (hablo) {
                    marcosSilencio++;
                }
                if (hablo && marcosSilencio >= MARCOS_SILENCIO_FINAL) break;
                if (!hablo && marcos >= MARCOS_SIN_VOZ) break;
            }
        } finally {
            try {
                grabadora.stop();
            } catch (IllegalStateException ignorado) {
                // La grabación no llegó a iniciar.
            }
            grabadora.release();
        }
        return hablo ? Arrays.copyOf(audio, total) : new float[0];
    }

    private long contextoModelo() {
        synchronized (CANDADO_MODELO) {
            if (contexto == 0) contexto = Whisper.iniciar(archivoModelo().getAbsolutePath());
            return contexto;
        }
    }

    private void resolverTexto(PluginCall call, String texto) {
        JSObject r = new JSObject();
        r.put("texto", texto);
        call.resolve(r);
    }

    private void notificarEstado(String estado) {
        JSObject e = new JSObject();
        e.put("estado", estado);
        notifyListeners("estadoDictado", e);
    }

    private static int hilos() {
        return Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors()));
    }

    // ---------- Modelo de voz ----------

    private File archivoModelo() {
        return new File(new File(getContext().getFilesDir(), "modelos"), NOMBRE_MODELO);
    }

    private void descargar() throws Exception {
        File destino = archivoModelo();
        if (destino.exists()) return;
        File carpeta = destino.getParentFile();
        // Modelos de versiones anteriores: se borran para no ocupar espacio
        File[] viejos = carpeta != null ? carpeta.listFiles() : null;
        if (viejos != null) {
            for (File f : viejos) {
                if (!f.getName().startsWith(NOMBRE_MODELO) && !f.delete()) f.deleteOnExit();
            }
        }
        if (carpeta != null && !carpeta.exists() && !carpeta.mkdirs()) throw new IOException("Sin espacio");
        File parcial = new File(destino.getPath() + ".parcial");

        HttpURLConnection conexion = (HttpURLConnection) new URL(URL_MODELO).openConnection();
        conexion.setConnectTimeout(20000);
        conexion.setReadTimeout(60000);
        conexion.setInstanceFollowRedirects(true);
        try {
            if (conexion.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + conexion.getResponseCode());
            long tamano = conexion.getContentLengthLong();
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            try (InputStream entrada = conexion.getInputStream(); OutputStream salida = new FileOutputStream(parcial)) {
                byte[] bufer = new byte[64 * 1024];
                long recibido = 0;
                long ultimoAviso = 0;
                int n;
                while ((n = entrada.read(bufer)) != -1) {
                    salida.write(bufer, 0, n);
                    sha.update(bufer, 0, n);
                    recibido += n;
                    long ahora = SystemClock.uptimeMillis();
                    if (ahora - ultimoAviso > 250) {
                        ultimoAviso = ahora;
                        JSObject p = new JSObject();
                        p.put("recibido", recibido);
                        p.put("total", tamano);
                        notifyListeners("progresoModelo", p);
                    }
                }
            }
            if (!hex(sha.digest()).equals(SHA256_MODELO)) throw new IOException("Modelo dañado");
            if (!parcial.renameTo(destino)) throw new IOException("No se pudo guardar el modelo");
        } finally {
            conexion.disconnect();
            if (parcial.exists() && !parcial.delete()) parcial.deleteOnExit();
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    // ---------- Compatibilidad ----------

    /** Requiere ARM de 64 bits con producto punto y FP16 (ARMv8.2), como se compiló libdictado.so. */
    private static boolean cpuCompatible() {
        if (Build.SUPPORTED_64_BIT_ABIS.length == 0 || !"arm64-v8a".equals(Build.SUPPORTED_64_BIT_ABIS[0])) return false;
        try (BufferedReader lector = new BufferedReader(new FileReader("/proc/cpuinfo"))) {
            String linea;
            while ((linea = lector.readLine()) != null) {
                if (linea.startsWith("Features")) {
                    return linea.contains("asimddp") && linea.contains("asimdhp");
                }
            }
        } catch (IOException ignorado) {
            return false;
        }
        return false;
    }
}
