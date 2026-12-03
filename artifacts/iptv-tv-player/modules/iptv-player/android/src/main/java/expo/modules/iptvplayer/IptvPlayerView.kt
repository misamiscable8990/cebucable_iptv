package expo.modules.iptvplayer

import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.net.wifi.WifiManager
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.videolan.libvlc.LibVLC
import org.videolan.libvlc.Media
import org.videolan.libvlc.MediaPlayer
import org.videolan.libvlc.util.VLCVideoLayout

class IptvPlayerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  companion object {
    private var globalMulticastLock: WifiManager.MulticastLock? = null
    private var lockRefCount = 0

    @Synchronized
    private fun acquireGlobalMulticastLock(context: Context) {
      if (globalMulticastLock == null) {
        val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        globalMulticastLock = wifiManager?.createMulticastLock("iptv-global-multicast")?.apply {
          setReferenceCounted(false)
        }
      }
      try {
        if (globalMulticastLock?.isHeld == false) {
          globalMulticastLock?.acquire()
        }
      } catch (_: Exception) {}
      lockRefCount++
    }

    @Synchronized
    private fun releaseGlobalMulticastLock() {
      lockRefCount--
      if (lockRefCount <= 0) {
        lockRefCount = 0
        try {
          if (globalMulticastLock?.isHeld == true) {
            globalMulticastLock?.release()
          }
        } catch (_: Exception) {}
      }
    }
  }

  private val libVlc = LibVLC(
    context.applicationContext,
    arrayListOf(
      "--no-audio",
      "--no-video-title-show",
      "--no-spu",
      "--no-osd",
      "--avcodec-fast",
      "--avcodec-skiploopfilter=4",
      "--avcodec-skip-frame=1",
      "--aspect-ratio=16:9",
      "--custom-aspect-ratio=16:9",
      "--crop=16:9",
      "--autoscale",
      "--network-caching=200",
      "--udp-caching=200",
      "--clock-jitter=0",
      "--clock-synchro=0",
      "--drop-late-frames",
      "--skip-frames",
      "--avcodec-hw=any"
    ),
  )
  private val mediaPlayer = MediaPlayer(libVlc)
  private val videoLayout = VLCVideoLayout(context)
  private var activeUrl: String? = null
  private var released = false
  private var remoteEnabled = true
  private var isPausedByLifecycle = false

  val onStreamError by EventDispatcher()

  init {
    setBackgroundColor(Color.BLACK)
    videoLayout.fitsSystemWindows = false
    addView(
      videoLayout,
      LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT),
    )
    mediaPlayer.attachViews(videoLayout, null, true, false)
    applyMuteAndAspectRatio()

    mediaPlayer.setEventListener { event ->
      when (event.type) {
        MediaPlayer.Event.Vout,
        MediaPlayer.Event.Playing,
        MediaPlayer.Event.ESAdded -> {
          post { applyMuteAndAspectRatio() }
          postDelayed({ applyMuteAndAspectRatio() }, 200)
          postDelayed({ applyMuteAndAspectRatio() }, 500)
        }
        MediaPlayer.Event.EncounteredError -> {
          post {
            onStreamError(
              mapOf("message" to "UDP multicast stream error or no signal received."),
            )
          }
        }
      }
    }

    acquireGlobalMulticastLock(context)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    val width = right - left
    val height = bottom - top
    if (width > 0 && height > 0) {
      videoLayout.layout(0, 0, width, height)
      applyMuteAndAspectRatio()
    }
  }

  private fun applyMuteAndAspectRatio() {
    if (released) return
    try {
      mediaPlayer.volume = 0
      mediaPlayer.aspectRatio = "16:9"
      mediaPlayer.scale = 0f
    } catch (_: Exception) {}
  }

  fun setStreamUrl(url: String?) {
    if (released || url.isNullOrBlank() || url == activeUrl) return
    activeUrl = url

    post {
      if (released) return@post
      try {
        mediaPlayer.stop()
        val media = Media(libVlc, Uri.parse(url))
        media.addOption(":no-audio")
        media.addOption(":aspect-ratio=16:9")
        media.addOption(":custom-aspect-ratio=16:9")
        media.addOption(":crop=16:9")
        media.addOption(":network-caching=200")
        media.addOption(":udp-caching=200")
        media.addOption(":clock-jitter=0")
        media.addOption(":clock-synchro=0")
        mediaPlayer.media = media
        media.release()
        mediaPlayer.volume = 0
        mediaPlayer.play()
        applyMuteAndAspectRatio()
        postDelayed({ applyMuteAndAspectRatio() }, 200)
        postDelayed({ applyMuteAndAspectRatio() }, 500)
        isPausedByLifecycle = false
      } catch (_: Exception) {
        onStreamError(
          mapOf("message" to "Could not play UDP multicast stream."),
        )
      }
    }
  }

  fun setRemoteEnabled(enabled: Boolean) {
    remoteEnabled = enabled
    isFocusable = enabled
    isFocusableInTouchMode = enabled
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility != View.VISIBLE) {
      stopPlaybackForBackground()
    } else {
      resumePlaybackFromBackground()
    }
  }

  private fun stopPlaybackForBackground() {
    post {
      if (released) return@post
      if (mediaPlayer.isPlaying) {
        isPausedByLifecycle = true
        try {
          mediaPlayer.stop()
        } catch (_: Exception) {}
      }
    }
  }

  private fun resumePlaybackFromBackground() {
    post {
      if (released) return@post
      if (isPausedByLifecycle && !activeUrl.isNullOrEmpty()) {
        isPausedByLifecycle = false
        try {
          mediaPlayer.stop()
          val url = activeUrl
          if (url != null) {
            val media = Media(libVlc, Uri.parse(url))
            media.addOption(":no-audio")
            media.addOption(":aspect-ratio=16:9")
            media.addOption(":custom-aspect-ratio=16:9")
            media.addOption(":crop=16:9")
            media.addOption(":network-caching=200")
            media.addOption(":udp-caching=200")
            media.addOption(":clock-jitter=0")
            media.addOption(":clock-synchro=0")
            mediaPlayer.media = media
            media.release()
            mediaPlayer.volume = 0
            mediaPlayer.play()
            applyMuteAndAspectRatio()
            postDelayed({ applyMuteAndAspectRatio() }, 200)
            postDelayed({ applyMuteAndAspectRatio() }, 500)
          }
        } catch (_: Exception) {}
      }
    }
  }

  override fun onDetachedFromWindow() {
    releasePlayer()
    super.onDetachedFromWindow()
  }

  private fun releasePlayer() {
    if (released) return
    released = true
    try {
      mediaPlayer.stop()
      mediaPlayer.detachViews()
      mediaPlayer.release()
      libVlc.release()
    } catch (_: Exception) {}
    releaseGlobalMulticastLock()
  }
}
