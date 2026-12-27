#pragma once

#if defined(__APPLE__)
#include <OpenGLES/ES2/gl.h>
#elif defined(GL_FILM_EVAS)
#include "EvasGl.h"
#else
#include <GLES2/gl2.h>
#endif
