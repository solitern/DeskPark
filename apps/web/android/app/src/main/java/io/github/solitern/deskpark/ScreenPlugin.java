package io.github.solitern.deskpark;

import android.content.pm.ActivityInfo;
import android.graphics.Color;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** 窗口底色与屏幕方向 */
@CapacitorPlugin(name = "Screen")
public class ScreenPlugin extends Plugin {

    /** 较旧的 WebView 不会画到状态栏和刘海下面，那里露出的就是窗口底色，需要和页面同色 */
    @PluginMethod
    public void setColor(PluginCall call) {
        final int color;
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException | StringIndexOutOfBoundsException e) {
            call.reject("颜色格式不对");
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().getDecorView().setBackgroundColor(color);
            call.resolve();
        });
    }

    /** portrait：竖屏（与 AndroidManifest 里启动时的值一致）；landscape：横屏，两个方向都行；auto：跟随手机 */
    @PluginMethod
    public void setOrientation(PluginCall call) {
        final int value;
        switch (call.getString("orientation", "auto")) {
            case "portrait":
                value = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                break;
            case "landscape":
                value = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                break;
            default:
                value = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(value);
            call.resolve();
        });
    }
}
