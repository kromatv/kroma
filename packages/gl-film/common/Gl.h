#pragma once

#if defined(__APPLE__)
#include <TargetConditionals.h>
#endif

#if defined(GL_FILM_EVAS)
#include "EvasGl.h"
#elif defined(__APPLE__) && TARGET_OS_IPHONE
#include <OpenGLES/ES2/gl.h>
#else
#include <GLES2/gl2.h>
#endif
