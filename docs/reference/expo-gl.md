# expo-gl: three.js in the phone app

What the live Kromies rely on when they are drawn in a React Native app, and
the traps on the way. Each fact names its source. Read 2026-12-25.

## Sources

- **DOC**: Expo docs, "GLView",
  <https://docs.expo.dev/versions/latest/sdk/gl-view/>.
- **SRC**: expo-gl 58.0.4 as installed: `ios/GLView.swift`,
  `android/src/main/java/expo/modules/gl/GLContext.java` and
  `common/EXWebGLMethods*.cpp`.
- **APPLE**: OpenGL ES Programming Guide, "Implementing a Multitasking-Aware
  OpenGL ES App",
  <https://developer.apple.com/library/archive/documentation/3DDrawing/Conceptual/OpenGLES_ProgrammingGuide/ImplementingaMultitasking-awareOpenGLESApplication/ImplementingaMultitasking-awareOpenGLESApplication.html>.
- **DEP**: OpenGL ES Hardware Platform Guide for iOS, "Introduction",
  <https://developer.apple.com/library/archive/documentation/OpenGLES/Conceptual/OpenGLESHardwarePlatformGuide_iOS/Introduction/Introduction.html>.
- **R3F**: `@react-three/fiber` 9.8.2, `native/dist/*.esm.js`.
- **THREE**: three 0.186.1, `build/three.cjs`.
- **RUN**: run here with the Hermes of React Native 0.88.

## Facts

- `GLView` gives a WebGL 2 context over OpenGL ES 3, drawn by the phone's GPU.
  (DOC, SRC)
- A frame reaches the screen only when `gl.endFrameEXP()` is called. (DOC)
- `msaaSamples` smooths the edges on iOS. Android ignores it. (DOC, SRC)
- `renderbufferStorageMultisample`, `compressedTexImage2D` and
  `getFramebufferAttachmentParameter` are not there. A call throws. (DOC, SRC)
- `pixelStorei` knows `UNPACK_FLIP_Y_WEBGL` and `UNPACK_ALIGNMENT`. Any other
  parameter writes a line to the console and does nothing. (SRC)
- The view has as many pixels as the screen under it, three for each point on
  most iPhones, and no option asks for fewer. (SRC)
- iOS ends an app that sends OpenGL ES commands from the background. (APPLE)
- OpenGL ES is deprecated since iOS 12. Apple points to Metal. (DEP)
- Hermes has no `WebAssembly`. (RUN)
- React Three Fiber's native entry replaces `URL.createObjectURL` for the whole
  app, claims the touches over its canvas and draws at the full density of the
  screen. (R3F)
- `require('three')` loads a second copy, `three.cjs`, which calls
  `process.emitWarning`. A phone has no such function. (THREE)

## What the code does with it

- `packages/kromies/src/stage/gl-root.ts` opens React Three Fiber's own root on
  the context of the view and ends each frame. A render into a texture is no
  frame.
- `gl-picture.component.tsx` draws a smaller view and scales it back up, so a
  Kromie has two pixels for each point.
- `use-app-frameloop.hook.ts` stops the drawing as soon as the app is no longer
  the active one.
- `model-loader.native.ts` unpacks the models with meshoptimizer's decoder in
  plain JavaScript, kept in `src/vendor/`.
- `clients/expo-build/kromies-metro.ts` gives Metro React Three Fiber's web
  build and the ES modules of three.js, so an app has one of each.
