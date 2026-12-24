package tr.siparis;

import android.app.*;
import android.content.*;
import android.os.*;
import android.widget.*;

public class Main extends Activity {
    private SharedPreferences prefs;
    private EditText address, code;

    private void button(LinearLayout panel, String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setOnClickListener(view -> action.run());
        panel.addView(button);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("orders", MODE_PRIVATE);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(48, 64, 48, 48);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(panel);
        setContentView(scroll);
        TextView title = new TextView(this);
        title.setText("Sipariş Zili");
        title.setTextSize(30);
        panel.addView(title);
        address = new EditText(this);
        address.setHint("https://site-adresiniz");
        address.setText(prefs.getString("url", ""));
        panel.addView(address);
        code = new EditText(this);
        code.setHint("Eşleştirme kodu");
        code.setInputType(129);
        code.setText(prefs.getString("code", ""));
        panel.addView(code);
        button(panel, "Takibi başlat", this::start);
        button(panel, "Takibi durdur", () -> stopService(new Intent(this, Monitor.class)));
        button(panel, "Bildirim sesi seç", () -> startActivityForResult(
            new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("audio/*").addCategory(Intent.CATEGORY_OPENABLE), 2));
        button(panel, "Test bildirimi", () -> Monitor.alert(this, "Test bildirimi", 20));
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    }

    private void start() {
        String url = address.getText().toString().trim().replaceAll("/+$", "");
        String token = code.getText().toString().trim();
        if (!url.matches("https://[a-zA-Z0-9.-]+") || token.isEmpty()
            || !getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            Toast.makeText(this, "Site adresini, kodu ve bildirim iznini kontrol edin.", Toast.LENGTH_LONG).show();
            return;
        }
        stopService(new Intent(this, Monitor.class));
        prefs.edit().putString("url", url).putString("code", token).apply();
        startForegroundService(new Intent(this, Monitor.class));
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 2 || result != RESULT_OK || data == null || data.getData() == null) return;
        getContentResolver().takePersistableUriPermission(data.getData(), Intent.FLAG_GRANT_READ_URI_PERMISSION);
        prefs.edit().putString("sound", data.getData().toString()).putString("channel", java.util.UUID.randomUUID().toString()).apply();
    }
}
