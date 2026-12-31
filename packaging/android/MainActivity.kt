// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
package IDENTIFIANT

import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Rouverte depuis les applications récentes, elle recevrait encore le fichier de la dernière fois, qui s'ouvrirait en double.
    if (savedInstanceState != null || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) intent = Intent(Intent.ACTION_MAIN)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Barres du système, encoche et clavier : la page garde toute la place libre, jamais dessous, quel que soit l'âge du moteur web.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById<View>(android.R.id.content)) { view, insets ->
      val edge = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
      view.setPadding(edge.left, edge.top, edge.right, edge.bottom)
      WindowInsetsCompat.CONSUMED
    }
    fitBars()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    fitBars()
  }

  // Téléphone couché : la barre d'état prendrait un dixième de la hauteur. Elle revient d'un glissement depuis le bord.
  private fun fitBars() {
    val now = resources.configuration
    val low = now.orientation == Configuration.ORIENTATION_LANDSCAPE && now.smallestScreenWidthDp < 600
    val bars = WindowInsetsControllerCompat(window, window.decorView)
    bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    if (low) bars.hide(WindowInsetsCompat.Type.statusBars()) else bars.show(WindowInsetsCompat.Type.statusBars())
  }

  // Retour ferme d'abord ce qui est ouvert dans la page ; s'il n'y a rien à fermer, l'application passe derrière, prête à revenir.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("dispatchEvent(new Event('retour', { cancelable: true }))") { free ->
          if (free != "false") moveTaskToBack(true)
        }
      }
    })
  }
}
