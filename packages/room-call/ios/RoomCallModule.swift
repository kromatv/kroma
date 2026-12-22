import ExpoModulesCore

public class RoomCallModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RoomCall")

    OnCreate {
      KMCallEngine.setUp()
    }
  }
}
