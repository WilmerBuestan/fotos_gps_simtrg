package ec.simtrg.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Selección de fotos ORIGINALES, con su GPS.
 *
 * Desde Android 10, el sistema borra la ubicación (EXIF GPS) de las fotos
 * que entrega a una app sin el permiso ACCESS_MEDIA_LOCATION; por eso las
 * fotos subidas desde el navegador del teléfono llegaban sin coordenadas.
 * Este plugin pide ese permiso, abre el selector de documentos y, para cada
 * foto, pide a MediaStore la versión original (setRequireOriginal). Copia
 * cada foto a la caché de la app y devuelve su ruta para que la página la
 * suba al backend como cualquier archivo.
 */
@CapacitorPlugin(
    name = "FotosOriginales",
    permissions = {
        @Permission(alias = "galeria", strings = { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.ACCESS_MEDIA_LOCATION }),
        @Permission(alias = "galeriaAndroid10", strings = { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION }),
        @Permission(alias = "galeriaAntigua", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class FotosOriginalesPlugin extends Plugin {

    private static final String TAG = "FotosOriginales";

    /** Permisos que corresponden a la versión de Android del teléfono. */
    private String aliasPermisos() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return "galeria";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return "galeriaAndroid10";
        return "galeriaAntigua";
    }

    @PluginMethod
    public void seleccionar(PluginCall call) {
        if (getPermissionState(aliasPermisos()) != PermissionState.GRANTED) {
            requestPermissionForAlias(aliasPermisos(), call, "trasPermisos");
            return;
        }
        abrirSelector(call);
    }

    /** Continúa aunque se nieguen los permisos: las fotos se suben sin GPS. */
    @PermissionCallback
    private void trasPermisos(PluginCall call) {
        abrirSelector(call);
    }

    private void abrirSelector(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "image/jpeg", "image/png" });
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, intent, "trasSeleccion");
    }

    @ActivityCallback
    private void trasSeleccion(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        Intent datos = resultado.getData();
        if (resultado.getResultCode() != Activity.RESULT_OK || datos == null) {
            call.reject("cancelado");
            return;
        }

        List<Uri> uris = new ArrayList<>();
        ClipData varias = datos.getClipData();
        if (varias != null) {
            for (int i = 0; i < varias.getItemCount(); i++) uris.add(varias.getItemAt(i).getUri());
        } else if (datos.getData() != null) {
            uris.add(datos.getData());
        }

        boolean permisoUbicacion = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED;

        File carpeta = new File(getContext().getCacheDir(), "fotos");
        vaciar(carpeta);

        JSArray fotos = new JSArray();
        for (Uri uri : uris) {
            try {
                fotos.put(copiar(uri, carpeta, permisoUbicacion));
            } catch (IOException | SecurityException e) {
                call.reject("No se pudo leer la foto " + uri.getLastPathSegment(), e);
                return;
            }
        }

        JSObject respuesta = new JSObject();
        respuesta.put("fotos", fotos);
        respuesta.put("permisoUbicacion", permisoUbicacion);
        call.resolve(respuesta);
    }

    private JSObject copiar(Uri uri, File carpeta, boolean permisoUbicacion) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        String nombre = nombreDe(resolver, uri);
        String tipo = resolver.getType(uri);

        InputStream entrada = null;
        boolean original = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q; // antes de Android 10 no se borraba el GPS
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && permisoUbicacion) {
            try {
                Uri media = MediaStore.getMediaUri(getContext(), uri);
                if (media != null) {
                    entrada = resolver.openInputStream(MediaStore.setRequireOriginal(media));
                    original = entrada != null;
                }
            } catch (Exception e) {
                Logger.warn(TAG, "No se obtuvo la foto original de " + uri + ": " + e.getMessage());
                entrada = null;
                original = false;
            }
        }
        if (entrada == null) entrada = resolver.openInputStream(uri);
        if (entrada == null) throw new IOException("Android no entregó el contenido de la foto");

        File destino = new File(carpeta, System.nanoTime() + "_" + nombre.replaceAll("[^A-Za-z0-9._-]", "_"));
        try (InputStream origen = entrada; OutputStream salida = new FileOutputStream(destino)) {
            byte[] bloque = new byte[64 * 1024];
            int leidos;
            while ((leidos = origen.read(bloque)) > 0) salida.write(bloque, 0, leidos);
        }

        JSObject foto = new JSObject();
        foto.put("ruta", destino.getAbsolutePath());
        foto.put("nombre", nombre);
        foto.put("tipo", tipo != null ? tipo : "image/jpeg");
        foto.put("tamano", destino.length());
        foto.put("original", original);
        return foto;
    }

    private static String nombreDe(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String nombre = cursor.getString(0);
                if (nombre != null && !nombre.isEmpty()) return nombre;
            }
        } catch (Exception e) {
            Logger.warn(TAG, "Sin nombre para " + uri + ": " + e.getMessage());
        }
        return "foto_" + System.currentTimeMillis() + ".jpg";
    }

    /** Borra las copias de la selección anterior para no llenar la caché. */
    private static void vaciar(File carpeta) {
        if (!carpeta.exists()) {
            carpeta.mkdirs();
            return;
        }
        File[] archivos = carpeta.listFiles();
        if (archivos == null) return;
        for (File archivo : archivos) {
            if (!archivo.delete()) Logger.warn(TAG, "No se pudo borrar " + archivo.getName());
        }
    }
}
