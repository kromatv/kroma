#pragma once

#include <Evas_GL.h>

namespace kroma::film {

/// The OpenGL ES calls of the context that draws, which an Evas canvas hands out as a table.
extern Evas_GL_API *evasGl;

} // namespace kroma::film

#define glActiveTexture ::kroma::film::evasGl->glActiveTexture
#define glAttachShader ::kroma::film::evasGl->glAttachShader
#define glBindBuffer ::kroma::film::evasGl->glBindBuffer
#define glBindFramebuffer ::kroma::film::evasGl->glBindFramebuffer
#define glBindTexture ::kroma::film::evasGl->glBindTexture
#define glBlendEquation ::kroma::film::evasGl->glBlendEquation
#define glBlendFunc ::kroma::film::evasGl->glBlendFunc
#define glBufferData ::kroma::film::evasGl->glBufferData
#define glClear ::kroma::film::evasGl->glClear
#define glClearColor ::kroma::film::evasGl->glClearColor
#define glColorMask ::kroma::film::evasGl->glColorMask
#define glCompileShader ::kroma::film::evasGl->glCompileShader
#define glCreateProgram ::kroma::film::evasGl->glCreateProgram
#define glCreateShader ::kroma::film::evasGl->glCreateShader
#define glDeleteBuffers ::kroma::film::evasGl->glDeleteBuffers
#define glDeleteFramebuffers ::kroma::film::evasGl->glDeleteFramebuffers
#define glDeleteProgram ::kroma::film::evasGl->glDeleteProgram
#define glDeleteShader ::kroma::film::evasGl->glDeleteShader
#define glDeleteTextures ::kroma::film::evasGl->glDeleteTextures
#define glDisable ::kroma::film::evasGl->glDisable
#define glDisableVertexAttribArray ::kroma::film::evasGl->glDisableVertexAttribArray
#define glDrawElements ::kroma::film::evasGl->glDrawElements
#define glEnable ::kroma::film::evasGl->glEnable
#define glEnableVertexAttribArray ::kroma::film::evasGl->glEnableVertexAttribArray
#define glFramebufferTexture2D ::kroma::film::evasGl->glFramebufferTexture2D
#define glGenBuffers ::kroma::film::evasGl->glGenBuffers
#define glGenFramebuffers ::kroma::film::evasGl->glGenFramebuffers
#define glGenTextures ::kroma::film::evasGl->glGenTextures
#define glGenerateMipmap ::kroma::film::evasGl->glGenerateMipmap
#define glGetAttribLocation ::kroma::film::evasGl->glGetAttribLocation
#define glGetError ::kroma::film::evasGl->glGetError
#define glGetProgramiv ::kroma::film::evasGl->glGetProgramiv
#define glGetUniformLocation ::kroma::film::evasGl->glGetUniformLocation
#define glLinkProgram ::kroma::film::evasGl->glLinkProgram
#define glPixelStorei ::kroma::film::evasGl->glPixelStorei
#define glReadPixels ::kroma::film::evasGl->glReadPixels
#define glShaderSource ::kroma::film::evasGl->glShaderSource
#define glTexImage2D ::kroma::film::evasGl->glTexImage2D
#define glTexParameteri ::kroma::film::evasGl->glTexParameteri
#define glUniform1fv ::kroma::film::evasGl->glUniform1fv
#define glUniform1i ::kroma::film::evasGl->glUniform1i
#define glUniform2f ::kroma::film::evasGl->glUniform2f
#define glUniform2fv ::kroma::film::evasGl->glUniform2fv
#define glUniform3fv ::kroma::film::evasGl->glUniform3fv
#define glUniform4fv ::kroma::film::evasGl->glUniform4fv
#define glUseProgram ::kroma::film::evasGl->glUseProgram
#define glVertexAttribPointer ::kroma::film::evasGl->glVertexAttribPointer
#define glViewport ::kroma::film::evasGl->glViewport
