package expo.modules.appicon

import expo.modules.kotlin.exception.CodedException

internal class UnknownIconException(name: String?) : CodedException("This app has no icon called $name")
