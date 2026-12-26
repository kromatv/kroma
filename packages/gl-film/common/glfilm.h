#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/// A film on the chip. Every call that takes one needs the OpenGL ES context it was opened on.
typedef struct glfilm_reel glfilm_reel;

/// Keeps a packed film for the views that show it, and gives its number, or 0 when the bytes are no film.
int32_t glfilm_keep(const void *bytes, size_t length);
void glfilm_drop(int32_t film);

/// For how many starts of the app in a row a film was not taken down as it should, as `file` holds it.
int32_t glfilm_lost_starts(const char *file);

/// On the disk once it returns: a driver can end the app, or the whole device, at any moment after.
/// None is only kept once the app has gone on for two seconds and no other number came.
void glfilm_set_lost_starts(const char *file, int32_t starts);

/// Null when no such film is kept, or the chip refuses it.
glfilm_reel *glfilm_open(int32_t film);

/// Makes a screen's size as large as the chip can keep up with. False when it cannot at any.
bool glfilm_fit(glfilm_reel *reel, int32_t *wide, int32_t *tall);

/// For how many seconds a film has played, and for how many it had when it was let go to its end.
typedef struct {
  double seconds;
  double freed;
} glfilm_played;

/// True once it drew the last frame.
bool glfilm_draw(glfilm_reel *reel, glfilm_played played, uint32_t frame, int32_t wide, int32_t tall);

/// Forgets the film. What the chip holds goes away with the context.
void glfilm_close(glfilm_reel *reel);

#ifdef __cplusplus
}
#endif
