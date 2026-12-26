file(GLOB _gl_film_sources CONFIGURE_DEPENDS
  "${CMAKE_CURRENT_SOURCE_DIR}/*.cpp"
  "${CMAKE_CURRENT_SOURCE_DIR}/../common/*.cpp")
target_sources(${RN_WEBOS_LIBRARY_TARGET} PRIVATE ${_gl_film_sources})
target_include_directories(${RN_WEBOS_LIBRARY_TARGET} PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/../common")
target_link_libraries(${RN_WEBOS_LIBRARY_TARGET} PUBLIC rn_webos_skia SDL3::SDL3-static)
