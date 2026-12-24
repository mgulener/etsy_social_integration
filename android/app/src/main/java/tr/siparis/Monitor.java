package tr.siparis;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.IBinder;
import java.net.URL;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public class Monitor extends Service {
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private volatile boolean stopped;

    private static Notification notification(Context context, String channel, String message) {
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, Main.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(context, channel)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Sipariş Zili").setContentText(message)
            .setContentIntent(open).setAutoCancel(true).build();
    }

    static void alert(Context context, String message, int id) {
        SharedPreferences prefs = context.getSharedPreferences("orders", MODE_PRIVATE);
        String channel = prefs.getString("channel", "sales");
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel sales = new NotificationChannel(channel, "Yeni siparişler", NotificationManager.IMPORTANCE_HIGH);
        String sound = prefs.getString("sound", null);
        if (sound != null) sales.setSound(Uri.parse(sound), new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        manager.createNotificationChannel(sales);
        manager.notify(id, notification(context, channel, message));
    }

    @Override public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("status", "Takip durumu", NotificationManager.IMPORTANCE_LOW));
        startForeground(1, notification(this, "status", "Bağlanıyor…"));
        worker.scheduleWithFixedDelay(this::check, 0, 60, TimeUnit.SECONDS);
    }

    private void status(String message) {
        if (!stopped) getSystemService(NotificationManager.class).notify(1, notification(this, "status", message));
    }

    private void check() {
        SharedPreferences prefs = getSharedPreferences("orders", MODE_PRIVATE);
        try {
            String url = prefs.getString("url", "");
            HttpsURLConnection connection = (HttpsURLConnection) new URL(url + "/api/android/orders").openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Authorization", "Bearer " + prefs.getString("code", ""));
            try {
                if (connection.getResponseCode() == 401) {
                    status("Yeni eşleştirme kodu gerekli");
                    return;
                }
                try (Scanner input = new Scanner(connection.getInputStream(), "UTF-8")) {
                    JSONObject response = new JSONObject(input.useDelimiter("\\A").next());
                    String key = url + "/" + response.getString("shop");
                    JSONArray ids = response.getJSONArray("ids");
                    Set<String> previous = prefs.getStringSet(key, null);
                    Set<String> current = new HashSet<>();
                    int count = 0;
                    for (int i = 0; i < ids.length(); i++) {
                        String id = ids.getString(i);
                        if (current.add(id) && previous != null && !previous.contains(id)) count++;
                    }
                    if (stopped) return;
                    if (count > 0) alert(this, count + " yeni ödenmiş Etsy siparişi", 2);
                    prefs.edit().putStringSet(key, current).apply();
                    status("Siparişler takip ediliyor");
                }
            } finally {
                connection.disconnect();
            }
        } catch (Exception error) {
            status("Bağlantı veya Etsy izni hatası. Tekrar denenecek.");
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) { return START_STICKY; }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onDestroy() {
        stopped = true;
        worker.shutdownNow();
        super.onDestroy();
    }
}
