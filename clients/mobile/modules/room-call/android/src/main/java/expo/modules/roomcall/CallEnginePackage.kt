package expo.modules.roomcall

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager
import com.oney.WebRTCModule.WebRTCModule
import com.oney.WebRTCModule.WebRTCModuleOptions
import com.oney.WebRTCModule.WebRTCModulePackage

private const val ENGINE = "WebRTCModule"
private const val QUANTUM_SAFE_KEYS = "WebRTC-EnableDtlsPqc/Enabled/"

/**
 * The WebRTC library's package as the app registers it, through
 * react-native.config.ts. The library's own makes its module, and the whole
 * engine with it, as the app launches; this one waits for the first call. The
 * engine then offers keys a quantum computer cannot work out.
 */
class CallEnginePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
    if (name != ENGINE) {
      return null
    }
    WebRTCModuleOptions.getInstance().fieldTrials = QUANTUM_SAFE_KEYS
    return WebRTCModule(reactContext)
  }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      ENGINE to ReactModuleInfo(ENGINE, WebRTCModule::class.java.name, false, false, false, false),
    )
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    WebRTCModulePackage().createViewManagers(reactContext)
}
