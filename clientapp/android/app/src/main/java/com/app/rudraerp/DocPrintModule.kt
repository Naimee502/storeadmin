package com.app.rudraerp

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Opens Android's own print screen for an HTML page, without a browser. */
class DocPrintModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  // Held while printing: the print job reads from this view after print() returns.
  private var printView: WebView? = null

  override fun getName(): String = NAME

  @ReactMethod
  fun print(html: String, title: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("PRINT_ERROR", "Open the app and try again.")
      return
    }
    activity.runOnUiThread {
      try {
        val view = WebView(activity)
        printView = view
        view.webViewClient = object : WebViewClient() {
          private var started = false

          override fun onPageFinished(v: WebView, url: String?) {
            if (started) return
            started = true
            try {
              val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
              val a4 = PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()
              manager.print(title, v.createPrintDocumentAdapter(title), a4)
              promise.resolve(true)
            } catch (e: Exception) {
              promise.reject("PRINT_ERROR", e.message, e)
            }
          }
        }
        view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
      } catch (e: Exception) {
        promise.reject("PRINT_ERROR", e.message, e)
      }
    }
  }

  companion object {
    const val NAME = "DocPrint"
  }
}
