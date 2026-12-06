package com.nanai_android_mascot.plugin.overlay

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.Uri
import android.os.Build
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

@InvokeArg
class ShowMenuArgs {
    var x: Double = 0.0
    var y: Double = 0.0
    var scope: Int = 0
}

@InvokeArg
class ResizePopupArgs {
    var width: Double = 0.0
    var height: Double = 0.0
}

@InvokeArg
class ShowSubmenuArgs {
    var menuType: String = ""
    var x: Double = 0.0
    var y: Double = 0.0
    var width: Double = 0.0
    var height: Double = 0.0
}

@InvokeArg
class ScopeArgs {
    var scopeId: Int = 0
}

@InvokeArg
class ShowBalloonArgs {
    var scopeId: Int = 0
    var payloadJson: String = "{}"
    var width: Double = 0.0
    var height: Double = 0.0
}

@InvokeArg
class ScopeSizeArgs {
    var scopeId: Int = 0
    var width: Double = 0.0
    var height: Double = 0.0
}

@InvokeArg
class DispatchOverlayEventArgs {
    var eventName: String = ""
    var payloadJson: String = "{}"
}

@TauriPlugin
class AndroidOverlayPlugin(private val activity: Activity) : Plugin(activity) {
    interface OverlayHostBridge {
        fun setupForegroundService(enabled: Boolean)
        fun updateOverlayTransparency(alpha: Float)
        fun updateClickThrough(enabled: Boolean)
        fun updateOverlaySize(width: Int, height: Int)
        fun showMenu(x: Double, y: Double, scope: Int)
        fun hideMenu()
        fun resizeMenu(width: Double, height: Double)
        fun showSubmenu(menuType: String, x: Double, y: Double, width: Double, height: Double)
        fun hideSubmenu()
        fun resizeSubmenu(width: Double, height: Double)
        fun hideOverlay()
        fun stopAndExit()
        fun showBalloon(scopeId: Int, payloadJson: String, width: Double, height: Double)
        fun hideBalloon(scopeId: Int)
        fun resizeBalloon(scopeId: Int, width: Double, height: Double)
        fun showSubchar(scopeId: Int, width: Double, height: Double)
        fun hideSubchar(scopeId: Int)
        fun dispatchOverlayEvent(eventName: String, payloadJson: String)
        fun updateNotificationTrayIcon(trayIconUri: String?) {}
        fun syncDisplayContinuity(mode: String, snapshotJson: String, restoreWithoutBoot: Boolean) {}
        fun setBackgroundAudioPolicy(allowBackgroundAudio: Boolean) {}
        fun onTrimMemory(level: Int) {}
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

    @Command
    fun showMenu(invoke: Invoke) {
        val args = invoke.parseArgs(ShowMenuArgs::class.java)
        hostBridge?.showMenu(args.x, args.y, args.scope)
        invoke.resolve()
    }

    @Command
    fun hideMenu(invoke: Invoke) {
        hostBridge?.hideMenu()
        invoke.resolve()
    }

    @Command
    fun resizeMenu(invoke: Invoke) {
        val args = invoke.parseArgs(ResizePopupArgs::class.java)
        hostBridge?.resizeMenu(args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun showSubmenu(invoke: Invoke) {
        val args = invoke.parseArgs(ShowSubmenuArgs::class.java)
        hostBridge?.showSubmenu(args.menuType, args.x, args.y, args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun hideSubmenu(invoke: Invoke) {
        hostBridge?.hideSubmenu()
        invoke.resolve()
    }

    @Command
    fun resizeSubmenu(invoke: Invoke) {
        val args = invoke.parseArgs(ResizePopupArgs::class.java)
        hostBridge?.resizeSubmenu(args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun hideOverlay(invoke: Invoke) {
        hostBridge?.hideOverlay()
        invoke.resolve()
    }

    @Command
    fun stopAndExit(invoke: Invoke) {
        hostBridge?.stopAndExit()
        invoke.resolve()
    }

    @Command
    fun showBalloon(invoke: Invoke) {
        val args = invoke.parseArgs(ShowBalloonArgs::class.java)
        hostBridge?.showBalloon(args.scopeId, args.payloadJson, args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun hideBalloon(invoke: Invoke) {
        val args = invoke.parseArgs(ScopeArgs::class.java)
        hostBridge?.hideBalloon(args.scopeId)
        invoke.resolve()
    }

    @Command
    fun resizeBalloon(invoke: Invoke) {
        val args = invoke.parseArgs(ScopeSizeArgs::class.java)
        hostBridge?.resizeBalloon(args.scopeId, args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun showSubchar(invoke: Invoke) {
        val args = invoke.parseArgs(ScopeSizeArgs::class.java)
        hostBridge?.showSubchar(args.scopeId, args.width, args.height)
        invoke.resolve()
    }

    @Command
    fun hideSubchar(invoke: Invoke) {
        val args = invoke.parseArgs(ScopeArgs::class.java)
        hostBridge?.hideSubchar(args.scopeId)
        invoke.resolve()
    }

    @Command
    fun dispatchOverlayEvent(invoke: Invoke) {
        val args = invoke.parseArgs(DispatchOverlayEventArgs::class.java)
        hostBridge?.dispatchOverlayEvent(args.eventName, args.payloadJson)
        invoke.resolve()
    }

    // Wave 3 (#295, #319, #324): plugin state + AudioManager focus + hostBridge delegation;
    // end-to-end Android physical-device verification remains pending.
    @Volatile
    private var lastTrayIconUri: String? = null
    @Volatile
    private var lastContinuityMode: String = "in_app"
    @Volatile
    private var lastContinuitySnapshotJson: String = "{}"
    @Volatile
    private var allowBackgroundAudio: Boolean = true
    @Volatile
    private var audioFocusState: String = "gained"

    private val audioManager: AudioManager? by lazy {
        activity.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }

    private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        val state = when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> "paused"
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> "ducked"
            AudioManager.AUDIOFOCUS_GAIN -> "gained"
            else -> audioFocusState
        }
        audioFocusState = state
        val payload = JSObject()
        payload.put("state", state)
        payload.put("allowBackgroundAudio", allowBackgroundAudio)
        trigger("android-audio-focus-changed", payload)
    }

    private var activeFocusRequest: AudioFocusRequest? = null

    private fun updateAudioFocusSubscription(shouldRequest: Boolean) {
        val am = audioManager ?: return
        if (shouldRequest) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    .setOnAudioFocusChangeListener(audioFocusListener)
                    .build()
                activeFocusRequest = req
                am.requestAudioFocus(req)
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(
                    audioFocusListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
                )
            }
        } else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                activeFocusRequest?.let { am.abandonAudioFocusRequest(it) }
                activeFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(audioFocusListener)
            }
            audioFocusState = "muted"
        }
    }

    @Command
    fun updateNotificationTrayIcon(invoke: Invoke) {
        val obj = invoke.getArgs()
        lastTrayIconUri = obj.getString("trayIconUri")
        hostBridge?.updateNotificationTrayIcon(lastTrayIconUri)
        invoke.resolve()
    }

    @Command
    fun syncDisplayContinuity(invoke: Invoke) {
        val obj = invoke.getArgs()
        lastContinuityMode = obj.getString("mode") ?: lastContinuityMode
        lastContinuitySnapshotJson = obj.getString("snapshotJson") ?: lastContinuitySnapshotJson
        hostBridge?.syncDisplayContinuity(lastContinuityMode, lastContinuitySnapshotJson, true)
        invoke.resolve()
    }

    @Command
    fun setBackgroundAudioPolicy(invoke: Invoke) {
        val obj = invoke.getArgs()
        allowBackgroundAudio = obj.getBoolean("allowBackgroundAudio", true)
        updateAudioFocusSubscription(allowBackgroundAudio)
        hostBridge?.setBackgroundAudioPolicy(allowBackgroundAudio)
        invoke.resolve()
    }

    fun dispatchTrimMemory(level: Int) {
        hostBridge?.onTrimMemory(level)
        val payload = JSObject()
        payload.put("level", level)
        trigger("android-trim-memory", payload)
    }
}
