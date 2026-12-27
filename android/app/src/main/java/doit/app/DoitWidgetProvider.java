package doit.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * DoIT home screen widget (Faza 3, tacka 2).
 *
 * Renderuje snapshot koji upisuje web sloj preko {@link DoitWidgetPlugin}:
 * header (datum), dnasnji zadaci (do 8 redova), footer i status kupovine sa
 * dugmetom "U kupovini sam" / "Zavrsi kupovinu".
 *
 * Dugme ne menja kucu direktno (HouseState zivi u WebView localStorage /
 * Firestore-u) - samo optimisticki flipne prikaz u SharedPreferences i u
 * pending queue upise {"type":"toggle_shopping"} koji JS preuzima cim je app
 * u zivotu. Tap na red upisuje {"type":"open_task","taskId":...} kroz
 * MainActivity intent.
 */
public class DoitWidgetProvider extends AppWidgetProvider {

    static final String ACTION_TOGGLE_SHOPPING = "doit.app.widget.ACTION_TOGGLE_SHOPPING";
    static final String ACTION_OPEN_TASK = "doit.app.widget.ACTION_OPEN_TASK";
    static final String EXTRA_WIDGET_ACTION = "doitWidgetAction";
    static final String EXTRA_TASK_ID = "doitWidgetTaskId";

    static final String PREFS = "doit_widget_prefs";
    static final String KEY_SNAPSHOT = "snapshot_v1";
    static final String KEY_PENDING = "pending_actions_v1";

    private static final int MAX_PENDING_ACTIONS = 20;
    private static final int MAX_RENDERED_ROWS = 8;

    private static final int COLOR_TEXT = Color.parseColor("#f3eee4");
    private static final int COLOR_MUTED = Color.parseColor("#9b9488");
    private static final int COLOR_GOLD = Color.parseColor("#c6a667");
    private static final int COLOR_GREEN = Color.parseColor("#7f9c78");
    private static final int COLOR_ON_BUTTON = Color.parseColor("#141310");

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(appWidgetId, buildViews(context));
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_TOGGLE_SHOPPING.equals(action)) {
            toggleShoppingLocally(context);
            updateAll(context);
            return;
        }
        super.onReceive(context, intent);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, DoitWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        for (int id : ids) {
            manager.updateAppWidget(id, buildViews(context));
        }
    }

    private static JSONObject readSnapshot(SharedPreferences sp) {
        String raw = sp.getString(KEY_SNAPSHOT, null);
        if (raw == null || raw.isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Optimisticki flip kupovine + queue akcije; autoritativni sync radi JS. */
    private static void toggleShoppingLocally(Context context) {
        SharedPreferences sp = prefs(context);
        JSONObject snapshot = readSnapshot(sp);
        if (snapshot == null) snapshot = new JSONObject();
        boolean mine = !snapshot.optBoolean("shoppingMine", false);
        String idle = snapshot.optString("shoppingIdleStatus", "");
        if (idle.isEmpty()) idle = context.getString(R.string.widget_shopping_status_default);
        try {
            snapshot.put("shoppingMine", mine);
            snapshot.put("shoppingActive", mine);
            snapshot.put(
                "shoppingButton",
                mine
                    ? context.getString(R.string.widget_shopping_done)
                    : context.getString(R.string.widget_shopping_idle)
            );
            snapshot.put(
                "shoppingStatus",
                mine ? context.getString(R.string.widget_shopping_status_mine) : idle
            );
            snapshot.put("generatedAt", System.currentTimeMillis());
        } catch (JSONException ignored) {
            // JSONObject sa primitivima ne baca u praksi; ako padne, queue i dalje radi.
        }
        sp.edit().putString(KEY_SNAPSHOT, snapshot.toString()).apply();

        try {
            JSONObject action = new JSONObject();
            action.put("type", "toggle_shopping");
            enqueueAction(context, action);
        } catch (JSONException ignored) {
            // nemoguce za fiksni objekat
        }
    }

    static void enqueueAction(Context context, JSONObject action) {
        SharedPreferences sp = prefs(context);
        JSONArray queue;
        try {
            queue = new JSONArray(sp.getString(KEY_PENDING, "[]"));
        } catch (JSONException e) {
            queue = new JSONArray();
        }
        while (queue.length() >= MAX_PENDING_ACTIONS) {
            queue.remove(0);
        }
        queue.put(action);
        sp.edit().putString(KEY_PENDING, queue.toString()).apply();
    }

    /** Vrati sve pending akcije kao JSON niz i isprazni queue. */
    static String consumePendingActions(Context context) {
        SharedPreferences sp = prefs(context);
        String raw = sp.getString(KEY_PENDING, "[]");
        if (raw == null || raw.isEmpty()) raw = "[]";
        sp.edit().putString(KEY_PENDING, "[]").apply();
        return raw;
    }

    private static PendingIntent openAppIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return PendingIntent.getActivity(
            context,
            1,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent openTaskIntent(Context context, String taskId, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_OPEN_TASK);
        intent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        intent.putExtra(EXTRA_WIDGET_ACTION, "open_task");
        intent.putExtra(EXTRA_TASK_ID, taskId);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent toggleShoppingIntent(Context context) {
        Intent intent = new Intent(context, DoitWidgetProvider.class);
        intent.setAction(ACTION_TOGGLE_SHOPPING);
        return PendingIntent.getBroadcast(
            context,
            2,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static RemoteViews buildViews(Context context) {
        String pkg = context.getPackageName();
        RemoteViews views = new RemoteViews(pkg, R.layout.widget_doit);
        JSONObject snapshot = readSnapshot(prefs(context));

        String header = snapshot != null ? snapshot.optString("header", "") : "";
        if (header.isEmpty()) header = context.getString(R.string.widget_brand);
        String footer = snapshot != null ? snapshot.optString("footer", "") : "";
        views.setTextViewText(R.id.widget_header, header);
        views.setTextViewText(R.id.widget_footer, footer);

        PendingIntent openApp = openAppIntent(context);
        views.setOnClickPendingIntent(R.id.widget_header, openApp);
        views.setOnClickPendingIntent(R.id.widget_brand, openApp);
        views.setOnClickPendingIntent(R.id.widget_footer, openApp);

        views.removeAllViews(R.id.widget_tasks);
        JSONArray tasks = snapshot != null ? snapshot.optJSONArray("tasks") : null;
        int count = tasks != null ? Math.min(tasks.length(), MAX_RENDERED_ROWS) : 0;
        int rendered = 0;
        for (int i = 0; i < count; i++) {
            JSONObject task = tasks.optJSONObject(i);
            if (task == null) continue;
            String title = task.optString("title", "");
            if (title.isEmpty()) continue;
            String id = task.optString("id", "");
            boolean completed = task.optBoolean("completed", false);
            String meta = task.optString("meta", "");

            RemoteViews row = new RemoteViews(pkg, R.layout.widget_doit_task_row);
            row.setTextViewText(R.id.widget_task_title, title);
            row.setTextViewText(R.id.widget_task_mark, completed ? "\u2713" : "\u2022");
            row.setTextColor(R.id.widget_task_mark, completed ? COLOR_GREEN : COLOR_GOLD);
            row.setTextColor(R.id.widget_task_title, completed ? COLOR_MUTED : COLOR_TEXT);
            row.setTextViewText(R.id.widget_task_meta, meta);
            row.setViewVisibility(R.id.widget_task_meta, meta.isEmpty() ? View.GONE : View.VISIBLE);
            if (!id.isEmpty()) {
                row.setOnClickPendingIntent(R.id.widget_task_row_root, openTaskIntent(context, id, 100 + i));
            }
            views.addView(R.id.widget_tasks, row);
            rendered++;
        }

        boolean synced = snapshot != null;
        views.setViewVisibility(R.id.widget_tasks, rendered > 0 ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_empty, rendered == 0 && !synced ? View.VISIBLE : View.GONE);

        String button = snapshot != null ? snapshot.optString("shoppingButton", "") : "";
        if (button.isEmpty()) button = context.getString(R.string.widget_shopping_idle);
        views.setTextViewText(R.id.widget_shopping_btn, button);
        boolean mine = snapshot != null && snapshot.optBoolean("shoppingMine", false);
        boolean active = snapshot != null && snapshot.optBoolean("shoppingActive", false);
        views.setInt(
            R.id.widget_shopping_btn,
            "setBackgroundResource",
            mine ? R.drawable.widget_btn_active : R.drawable.widget_btn_idle
        );
        views.setTextColor(R.id.widget_shopping_btn, COLOR_ON_BUTTON);
        views.setOnClickPendingIntent(R.id.widget_shopping_btn, toggleShoppingIntent(context));

        String status = snapshot != null ? snapshot.optString("shoppingStatus", "") : "";
        if (status.isEmpty()) status = context.getString(R.string.widget_shopping_status_default);
        views.setTextViewText(R.id.widget_shopping_status, status);
        views.setTextColor(
            R.id.widget_shopping_status,
            active ? (mine ? COLOR_GREEN : COLOR_GOLD) : COLOR_MUTED
        );

        return views;
    }
}
