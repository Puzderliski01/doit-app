package doit.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor plugin "DoitShortcuts" (Faza 3, tacka 3 - Brze akcije).
 *
 * Static app shortcuts (res/xml/shortcuts.xml) salju intent na MainActivity
 * sa extra "doitShortcutAction" ("new_task" | "open_list").
 *
 * getPendingAction()   - vraca { action } (cita i brise pending)
 * event "shortcutAction" - signal bez payload-a; JS sam drainuje queue
 *                          (da ne bi dvaput primenio istu akciju)
 */
@CapacitorPlugin(name = "DoitShortcuts")
public class DoitShortcutsPlugin extends Plugin {

    static final String EXTRA_SHORTCUT_ACTION = "doitShortcutAction";
    static final String ACTION_NEW_TASK = "new_task";
    static final String ACTION_OPEN_LIST = "open_list";
    static final String PREFS = "doit_shortcut_prefs";
    static final String KEY_PENDING = "pending_action_v1";

    private static DoitShortcutsPlugin instance;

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
    public void getPendingAction(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String action = sp.getString(KEY_PENDING, "");
        sp.edit().remove(KEY_PENDING).apply();
        JSObject result = new JSObject();
        result.put("action", action != null ? action : "");
        call.resolve(result);
    }

    static boolean isQuickAction(String value) {
        return ACTION_NEW_TASK.equals(value) || ACTION_OPEN_LIST.equals(value);
    }

    /**
     * Obradi intent iz shortcut-a. Zove se iz MainActivity onCreate/onNewIntent;
     * extra se uklanja da ponovljeni poziv ne duplira akciju.
     */
    static void handleIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getStringExtra(EXTRA_SHORTCUT_ACTION);
        if (action == null) return;
        intent.removeExtra(EXTRA_SHORTCUT_ACTION);
        if (!isQuickAction(action)) return;

        context
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_PENDING, action)
            .apply();

        if (instance != null) {
            JSObject signal = new JSObject();
            signal.put("available", true);
            instance.notifyListeners("shortcutAction", signal);
        }
    }
}
