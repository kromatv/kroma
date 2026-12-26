import OpenGLES
import QuartzCore
import UIKit
import os

private func told(_ format: String, _ values: CVarArg...) {
  let line = String(format: format, arguments: values)
  FileHandle.standardError.write(Data((line + "\n").utf8))
  os_log(.error, "%{public}@", line)
}

/// Draws a film on a thread of its own, so that what the app does as it starts never holds a frame.
final class Projector: NSObject {
  enum News {
    case ready, over, lost
  }

  private let film: Int32
  private let screen: CAEAGLLayer
  private let timeline: Timeline
  private let tell: (News) -> Void
  private var thread: Thread?

  private var context: EAGLContext?
  private var reel: OpaquePointer?
  private var link: CADisplayLink?
  private var frame: GLuint = 0
  private var buffer: GLuint = 0
  private var wide: Int32 = 0
  private var tall: Int32 = 0
  private var isReady = false
  private var isOver = false
  private var isClosed = false
  private var second = -1
  private var drawn = 0
  private var slowest = 0.0
  private var last = 0.0

  init(film: Int32, screen: CAEAGLLayer, timeline: Timeline, tell: @escaping (News) -> Void) {
    self.film = film
    self.screen = screen
    self.timeline = timeline
    self.tell = tell
  }

  func open(scale: CGFloat) {
    let size = screen.bounds.size
    let fresh = Thread { [self] in
      RunLoop.current.add(Port(), forMode: .default)
      if !start(on: size, scale: scale) {
        tell(.lost)
      }
      while !isClosed {
        RunLoop.current.run(mode: .default, before: .distantFuture)
      }
    }
    fresh.name = "GlFilm"
    fresh.qualityOfService = .userInteractive
    thread = fresh
    fresh.start()
  }

  func close() {
    ask(#selector(end), waits: false)
  }

  /// The chip is idle once this returns.
  func rest() {
    ask(#selector(pause), waits: true)
  }

  func wake() {
    ask(#selector(resume), waits: false)
  }

  private func ask(_ selector: Selector, waits: Bool) {
    if let thread {
      perform(selector, on: thread, with: nil, waitUntilDone: waits)
    }
  }

  private func start(on size: CGSize, scale: CGFloat) -> Bool {
    guard let made = EAGLContext(api: .openGLES2), EAGLContext.setCurrent(made) else {
      told("IntroLab no context")
      return false
    }
    context = made
    reel = glfilm_open(film)
    told("IntroLab opened film %d: %d on \(String(cString: glGetString(GLenum(GL_RENDERER))))", film, reel == nil ? 0 : 1)
    guard let reel else {
      return false
    }
    let whole = Int32(size.width * scale)
    wide = whole
    tall = Int32(size.height * scale)
    let before = CACurrentMediaTime()
    let fits = glfilm_fit(reel, &wide, &tall)
    told("IntroLab fit %d to %d x %d: %d in %.0f ms", whole, wide, tall, fits ? 1 : 0, (CACurrentMediaTime() - before) * 1000)
    guard fits, keepScreen(made, scale: scale * CGFloat(wide) / CGFloat(whole)) else {
      return false
    }
    let started = CADisplayLink(target: self, selector: #selector(draw))
    started.preferredFramesPerSecond = 60
    started.add(to: .current, forMode: .default)
    link = started
    return true
  }

  private func keepScreen(_ context: EAGLContext, scale: CGFloat) -> Bool {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    screen.contentsScale = scale
    CATransaction.commit()
    glGenFramebuffers(1, &frame)
    glGenRenderbuffers(1, &buffer)
    glBindFramebuffer(GLenum(GL_FRAMEBUFFER), frame)
    glBindRenderbuffer(GLenum(GL_RENDERBUFFER), buffer)
    guard context.renderbufferStorage(Int(GL_RENDERBUFFER), from: screen) else {
      told("IntroLab no storage: error %x, scale %.3f, %.0f x %.0f", glGetError(), scale, screen.bounds.width, screen.bounds.height)
      return false
    }
    glFramebufferRenderbuffer(
      GLenum(GL_FRAMEBUFFER), GLenum(GL_COLOR_ATTACHMENT0), GLenum(GL_RENDERBUFFER), buffer)
    glGetRenderbufferParameteriv(GLenum(GL_RENDERBUFFER), GLenum(GL_RENDERBUFFER_WIDTH), &wide)
    glGetRenderbufferParameteriv(GLenum(GL_RENDERBUFFER), GLenum(GL_RENDERBUFFER_HEIGHT), &tall)
    told("IntroLab screen %d x %d, frame %x, error %x", wide, tall, glCheckFramebufferStatus(GLenum(GL_FRAMEBUFFER)), glGetError())
    return glCheckFramebufferStatus(GLenum(GL_FRAMEBUFFER)) == GLenum(GL_FRAMEBUFFER_COMPLETE)
  }

  @objc private func draw(_ link: CADisplayLink) {
    let played = timeline.played(at: link.targetTimestamp)
    guard let reel, let context, !isOver, played != nil || !isReady else {
      return
    }
    let wasLast = glfilm_draw(reel, played ?? glfilm_played(seconds: 0, freed: 0), frame, wide, tall)
    context.presentRenderbuffer(Int(GL_RENDERBUFFER))
    count(played?.seconds ?? 0)
    if !isReady {
      told("IntroLab first frame")
      isReady = true
      tell(.ready)
    }
    if wasLast {
      told("IntroLab over")
      isOver = true
      link.isPaused = true
      tell(.over)
    }
  }

  private func count(_ seconds: Double) {
    let now = CACurrentMediaTime()
    if last > 0 { slowest = max(slowest, (now - last) * 1000) }
    last = now
    drawn += 1
    if Int(seconds) != second {
      told("IntroLab second %d: %d frames, slowest %.0f ms", second, drawn, slowest)
      second = Int(seconds)
      drawn = 0
      slowest = 0
    }
  }

  @objc private func pause() {
    link?.isPaused = true
    glFinish()
  }

  @objc private func resume() {
    link?.isPaused = isOver
  }

  @objc private func end() {
    link?.invalidate()
    glfilm_close(reel)
    reel = nil
    context = nil
    EAGLContext.setCurrent(nil)
    isClosed = true
  }
}
