package expo.modules.whatsappcomposer

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class WhatsAppComposerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WhatsAppComposer")

    AsyncFunction("open") { fileUri: String, message: String, phone: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("App is not ready.")
      val activity = appContext.currentActivity ?: throw IllegalStateException("App is not active.")
      val uri = Uri.parse(fileUri)
      require(uri.scheme == "file") { "A local card image is required." }
      val file = File(requireNotNull(uri.path)).canonicalFile
      require(file.isFile && file.parentFile == context.cacheDir.canonicalFile && file.name.startsWith("membership-card-")) {
        "The card image is unavailable."
      }
      val contentUri = FileProvider.getUriForFile(context, "${context.packageName}.SharingFileProvider", file)
      val digits = phone.filter { it.isDigit() }
      val number = if (digits.length == 10) "91$digits" else digits
      val packages = listOf("com.whatsapp", "com.whatsapp.w4b")
      var opened = false
      for (packageName in packages) {
        val intent = Intent(Intent.ACTION_SEND).apply {
          type = "image/png"
          setPackage(packageName)
          putExtra(Intent.EXTRA_STREAM, contentUri)
          putExtra(Intent.EXTRA_TEXT, message)
          clipData = ClipData.newUri(context.contentResolver, "Membership card", contentUri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          // WhatsApp may use this to preselect a chat. Its handling is app-dependent.
          if (number.length in 10..15) putExtra("jid", "$number@s.whatsapp.net")
        }
        try {
          activity.startActivity(intent)
          opened = true
          break
        } catch (_: android.content.ActivityNotFoundException) {
          // Try the other WhatsApp edition.
        }
      }
      if (!opened) throw IllegalStateException("Install WhatsApp or WhatsApp Business to share this card.")
      true
    }
  }
}
