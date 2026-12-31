// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
package IDENTIFIANT

import android.app.Activity
import android.net.Uri
import android.provider.OpenableColumns
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.OutputStream
import kotlin.concurrent.thread

@InvokeArg
class FichierArgs {
  lateinit var uri: String
  lateinit var path: String
  var limit: Long = 0
}

/** Copie entre un fichier choisi dans le système et le dossier privé de l'application. Appelé par le côté Rust seulement, jamais par la page. */
@TauriPlugin
class Fichiers(private val activity: Activity) : Plugin(activity) {
  @Command
  fun read(invoke: Invoke) = work(invoke) { args, uri ->
    // La taille annoncée n'est jamais lue : certains gestionnaires de fichiers disent zéro pour un fichier plein.
    val source = activity.contentResolver.openAssetFileDescriptor(uri, "r") ?: throw IllegalStateException("vide")
    source.use { s ->
      val input: InputStream = if (s.startOffset == 0L) FileInputStream(s.fileDescriptor) else s.createInputStream()
      File(args.path).outputStream().use { copy(input, it, args.limit) }
    }
    nameOf(uri)
  }

  @Command
  fun write(invoke: Invoke) = work(invoke) { args, uri ->
    // « wt » efface l'ancien contenu. Fermer le flux prévient le fournisseur, qui note la vraie taille.
    val target = activity.contentResolver.openOutputStream(uri, "wt") ?: throw IllegalStateException("fermé")
    target.use { out -> File(args.path).inputStream().use { copy(it, out, Long.MAX_VALUE) } }
    null
  }

  /** Hors du fil principal : un fichier dans le nuage peut prendre plusieurs secondes. */
  private fun work(invoke: Invoke, task: (FichierArgs, Uri) -> String?) {
    val args = invoke.parseArgs(FichierArgs::class.java)
    thread {
      try {
        val uri = Uri.parse(args.uri)
        require(uri.scheme == "content")
        val name = task(args, uri)
        invoke.resolve(JSObject().apply { put("name", name) })
      } catch (e: Exception) {
        invoke.reject("refus")
      }
    }
  }

  private fun copy(from: InputStream, to: OutputStream, limit: Long) {
    val buffer = ByteArray(1 shl 16)
    var left = limit
    while (left > 0) {
      val n = from.read(buffer, 0, minOf(left, buffer.size.toLong()).toInt())
      if (n < 0) break
      to.write(buffer, 0, n)
      left -= n
    }
  }

  private fun nameOf(uri: Uri): String? =
    activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
}
