#include "glfilm.h"

#include <jni.h>

#include <bit>
#include <cstdint>

namespace {

glfilm_reel *reelAt(jlong reel) {
  return std::bit_cast<glfilm_reel *>(static_cast<std::uintptr_t>(reel));
}

} // namespace

extern "C" {

JNIEXPORT jint JNICALL Java_expo_modules_glfilm_Reels_keep(JNIEnv *env, jobject, jbyteArray bytes) {
  const auto length = static_cast<size_t>(env->GetArrayLength(bytes));
  auto *raw = env->GetByteArrayElements(bytes, nullptr);
  const auto film = glfilm_keep(raw, length);
  env->ReleaseByteArrayElements(bytes, raw, JNI_ABORT);
  return film;
}

JNIEXPORT void JNICALL Java_expo_modules_glfilm_Reels_drop(JNIEnv *, jobject, jint film) {
  glfilm_drop(film);
}

JNIEXPORT jint JNICALL Java_expo_modules_glfilm_Reels_lostStarts(JNIEnv *env, jobject, jstring file) {
  const auto *path = env->GetStringUTFChars(file, nullptr);
  const auto lost = glfilm_lost_starts(path);
  env->ReleaseStringUTFChars(file, path);
  return lost;
}

JNIEXPORT void JNICALL Java_expo_modules_glfilm_Reels_setLostStarts(JNIEnv *env, jobject, jstring file, jint lost) {
  const auto *path = env->GetStringUTFChars(file, nullptr);
  glfilm_set_lost_starts(path, lost);
  env->ReleaseStringUTFChars(file, path);
}

JNIEXPORT jlong JNICALL Java_expo_modules_glfilm_Reels_open(JNIEnv *, jobject, jint film) {
  return static_cast<jlong>(std::bit_cast<std::uintptr_t>(glfilm_open(film)));
}

JNIEXPORT jboolean JNICALL Java_expo_modules_glfilm_Reels_fit(JNIEnv *env, jobject, jlong reel, jintArray size) {
  jint sides[2];
  env->GetIntArrayRegion(size, 0, 2, sides);
  if (!glfilm_fit(reelAt(reel), &sides[0], &sides[1])) return JNI_FALSE;
  env->SetIntArrayRegion(size, 0, 2, sides);
  return JNI_TRUE;
}

JNIEXPORT jboolean JNICALL Java_expo_modules_glfilm_Reels_draw(
    JNIEnv *, jobject, jlong reel, jdouble seconds, jdouble freed, jint wide, jint tall) {
  return glfilm_draw(reelAt(reel), {seconds, freed}, 0, wide, tall) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL Java_expo_modules_glfilm_Reels_close(JNIEnv *, jobject, jlong reel) {
  glfilm_close(reelAt(reel));
}

} // extern "C"
