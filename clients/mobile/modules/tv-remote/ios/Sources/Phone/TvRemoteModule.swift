import ExpoModulesCore

/**
 * Tells the remote's Live Activity which TV its buttons drive, or that it drives none.
 */
public class TvRemoteModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TvRemote")

    AsyncFunction("aim") { (target: String?) throws in
      try TargetStore.keep(target.map { Data($0.utf8) })
    }
  }
}
