# expo-gl: three.js in the phone app

What the live Kromies rely on when they are drawn in a React Native app, and
the traps on the way. Each fact names its source. Read 2026-12-25.

## Sources

- **DOC**: Expo docs, "GLView",
  <https://docs.expo.dev/versions/latest/sdk/gl-view/>.
- **SRC**: expo-gl 58.0.4 as installed: `ios/GLView.swift`, `ios/GLContext.swift`,
  `android/src/main/java/expo/modules/gl/GLContext.java`,
  `android/src/main/cpp/EXGLJniApi.cpp`, `common/EXGLNativeContext.cpp` and `common/EXWebGLMethods*.cpp`.
- **APPLE**: OpenGL ES Programming Guide, "Implementing a Multitasking-Aware
  OpenGL ES App",
  <https://developer.apple.com/library/archive/documentation/3DDrawing/Conceptual/OpenGLES_ProgrammingGuide/ImplementingaMultitasking-awareOpenGLESApplication/ImplementingaMultitasking-awareOpenGLESApplication.html>.
- **DEP**: OpenGL ES Hardware Platform Guide for iOS, "Introduction",
  <https://developer.apple.com/library/archive/documentation/OpenGLES/Conceptual/OpenGLESHardwarePlatformGuide_iOS/Introduction/Introduction.html>.
- **R3F**: `@react-three/fiber` 9.8.2, `native/dist/*.esm.js`.
- **THREE**: three 0.186.1, `build/three.cjs` and
  `examples/jsm/loaders/GLTFLoader.js`.
- **RN**: react-native-tvos 0.88.2-0, `Libraries/Blob/BlobManager.js`.
- **RUN**: run here with the Hermes of React Native 0.88.
- **EMU**: a release build of the phone app on an Android 15 emulator,
  2026-12-25.
- **SIM**: the phone app on an iPhone simulator of iOS 27.2, 2026-12-25.

## Facts

- `GLView` gives a WebGL 2 context over OpenGL ES 3, drawn by the phone's GPU.
  (DOC, SRC)
- A frame reaches the screen only when `gl.endFrameEXP()` is called. (DOC)
- Commands are only queued. A thread of their own runs them, the queue has no
  end, and `endFrameEXP` does not wait. On a slow GPU the frames pile up in
  memory and the screen falls further behind. (SRC, SIM)
- A call with an answer, such as `getError` or `getProgramParameter`, waits for
  the whole queue and holds JavaScript meanwhile. On iOS the queue stands still
  while the app is not active, so that wait lasts until it is active again.
  (SRC)
- `GLView.takeSnapshotAsync` is the one way to hear that the queue is done
  without waiting for it. It writes a picture to the cache, to be deleted. On
  iOS its `rect` has to be a point wide at least, or the app closes. (SRC)
- Android takes the surface of the view away while another page is over it, and
  its context ends there. Back on screen the view makes a new one and calls
  `onContextCreate` again. What is asked of the old one is ignored, and
  `takeSnapshotAsync` fails with "GLContext not found". (SRC, EMU)
- An iOS simulator draws OpenGL ES without a GPU, a few frames a second at best.
  (SIM)
- `msaaSamples` smooths the edges on iOS. Android ignores it. (DOC, SRC)
- `renderbufferStorageMultisample`, `compressedTexImage2D` and
  `getFramebufferAttachmentParameter` are not there. A call throws. (DOC, SRC)
- `pixelStorei` knows `UNPACK_FLIP_Y_WEBGL` and `UNPACK_ALIGNMENT`. Any other
  parameter writes a line to the console and does nothing. (SRC)
- The view has as many pixels as the screen under it, three for each point on
  most iPhones, and no option asks for fewer. (SRC)
- iOS ends an app that sends OpenGL ES commands from the background. (APPLE)
- OpenGL ES is deprecated since iOS 12. Apple points to Metal. (DEP)
- Expo makes a view by its class. Its rules keep the constructor of an
  `ExpoView`, and the Android `GLView` is a plain `TextureView`, so a release
  build strips its constructor and the app closes with "Didn't find a correct
  constructor". The native half calls `GLContext.flush()` by name, and a release
  build renames that too. expo-gl has no rules of its own. (SRC, EMU) More on
  what a release build strips:
  [android-release-shrinking.md](android-release-shrinking.md).
- Hermes has no `WebAssembly`. (RUN)
- React Three Fiber's native entry replaces `URL.createObjectURL` for the whole
  app, claims the touches over its canvas and draws at the full density of the
  screen. (R3F)
- three.js reads a picture inside a model through a `Blob` made of bytes, which
  React Native refuses to make: "Creating blobs from 'ArrayBuffer' and
  'ArrayBufferView' are not supported". (THREE, RN)
- `require('three')` loads a second copy, `three.cjs`, which calls
  `process.emitWarning`. A phone has no such function. (THREE)

## What the code does with it

- `packages/kromies/src/stage/gl-root.ts` opens React Three Fiber's own root on
  the context of the view and ends each frame. A render into a texture is no
  frame.
- It draws the first frame while the still picture is on screen, and says when
  the phone is done with it.
- `pace.ts` then asks every two seconds whether the phone keeps up. More than 15
  frames behind, it draws half as many. Behind again, it gives up and the
  picture comes back.
- `gl-picture.component.tsx` puts the scene into each new context of the view,
  with the picture in between.
- It draws a smaller view and scales it back up, so a Kromie has two pixels for
  each point.
- `use-app-frameloop.hook.ts` stops the drawing as soon as the app is no longer
  the active one.
- `model-loader.native.ts` unpacks the models with meshoptimizer's decoder in
  plain JavaScript, kept in `src/vendor/`.
- `clients/expo-build/kromies-metro.ts` gives Metro React Three Fiber's web
  build and the ES modules of three.js, so an app has one of each.
- `clients/mobile/plugins/with-kept-gl.ts` keeps, in the Android app, the two
  names a release build strips.
