package com.nanai_android_mascot.plugin.overlay

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class ForegroundServiceArgs {
    var enabled: Boolean = false
}

@InvokeArg
class TransparencyArgs {
    var alpha: Float = 1.0f
}

@InvokeArg
class ClickThroughArgs {
    var enabled: Boolean = false
}

@InvokeArg
class ResizeOverlayArgs {
    var width: Int = 0
    var height: Int = 0
}

@TauriPlugin
class AndroidOverlayPlugin(private val activity: Activity) : Plugin(activity) {
    interface OverlayHostBridge {
        fun setupForegroundService(enabled: Boolean)
        fun updateOverlayTransparency(alpha: Float)
        fun updateClickThrough(enabled: Boolean)
        fun updateOverlaySize(width: Int, height: Int)
    }

    companion object {
        @JvmStatic
        var hostBridge: OverlayHostBridge? = null
    }

    @Command
    fun getOverlayPermissionState(invoke: Invoke) {
        val ret = JSObject()
        ret.put("granted", Settings.canDrawOverlays(activity))
        invoke.resolve(ret)
    }

    @Command
    fun requestOverlayPermission(invoke: Invoke) {
        activity.runOnUiThread {
            activity.startActivity(
                Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${activity.packageName}")
                )
            )
        }
        invoke.resolve()
    }

    @Command
    fun setupForegroundService(invoke: Invoke) {
        val args = invoke.parseArgs(ForegroundServiceArgs::class.java)
        hostBridge?.setupForegroundService(args.enabled)
        invoke.resolve()
    }

    @Command
    fun setOverlayTransparency(invoke: Invoke) {
        val args = invoke.parseArgs(TransparencyArgs::class.java)
        hostBridge?.updateOverlayTransparency(args.alpha)
        invoke.resolve()
    }

    @Command
    fun setClickThrough(invoke: Invoke) {
        val args = invoke.parseArgs(ClickThroughArgs::class.java)
        hostBridge?.updateClickThrough(args.enabled)
        invoke.resolve()
    }

    @Command
    fun resizeOverlayWindow(invoke: Invoke) {
        val args = invoke.parseArgs(ResizeOverlayArgs::class.java)
        hostBridge?.updateOverlaySize(args.width, args.height)
        invoke.resolve()
    }
}
