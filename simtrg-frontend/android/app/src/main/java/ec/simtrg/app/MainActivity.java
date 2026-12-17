package ec.simtrg.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin propio: selección de fotos originales con su GPS.
        registerPlugin(FotosOriginalesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
