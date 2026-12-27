package doit.app;

import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Capacitor plugin "DoitWidget" (Faza 3, tacka 2).
 *
 * update({ snapshot })        - cuva WidgetSnapshot JSON i osvezi sve widgete
 * getPendingActions()         - vraca { raw } (JSON niz akcija) i prazni queue
 * event "widgetAction"        - signal da je pristigla akcija (JS sam drainuje)
 */
@CapacitorPlugin(name = "DoitWidget")
public class DoitWidgetPlugin extends Plugin {

    private static DoitWidgetPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot", "");
        if (snapshot == null || snapshot.isEmpty()) {
            call.reject("snapshot is required");
            return;
        }
        try {
            new JSONObject(snapshot);
        } catch (JSONException e) {
            call.reject("snapshot must be a JSON object");
            return;
        }
        Context context = getContext();
        DoitWidgetProvider.prefs(context)
            .edit()
            .putString(DoitWidgetProvider.KEY_SNAPSHOT, snapshot)
            .apply();
        DoitWidgetProvider.updateAll(context);
        call.resolve();
    }

    @PluginMethod
    public void getPendingActions(PluginCall call) {
        String raw = DoitWidgetProvider.consumePendingActions(getContext());
        JSObject result = new JSObject();
        result.put("raw", raw);
        call.resolve(result);
    }

    /**
     * Obradi intent iz widgeta (tap na red zadatka). Zove se iz MainActivity
     * onCreate/onNewIntent; extra se uklanja da ponovljeni poziv ne duplira akciju.
     */
    static void handleIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getStringExtra(DoitWidgetProvider.EXTRA_WIDGET_ACTION);
        if (action == null) return;
        intent.removeExtra(DoitWidgetProvider.EXTRA_WIDGET_ACTION);
        String taskId = intent.getStringExtra(DoitWidgetProvider.EXTRA_TASK_ID);
        intent.removeExtra(DoitWidgetProvider.EXTRA_TASK_ID);

        if ("open_task".equals(action) && taskId != null && !taskId.isEmpty()) {
            try {
                JSONObject payload = new JSONObject();
                payload.put("type", "open_task");
                payload.put("taskId", taskId);
                DoitWidgetProvider.enqueueAction(context, payload);
            } catch (JSONException e) {
                return;
            }
            if (instance != null) {
                JSObject signal = new JSObject();
                signal.put("available", true);
                instance.notifyListeners("widgetAction", signal);
            }
        }
    }
}
