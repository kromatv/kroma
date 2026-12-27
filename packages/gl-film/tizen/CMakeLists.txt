file(GLOB _gl_film_sources CONFIGURE_DEPENDS
  "${CMAKE_CURRENT_SOURCE_DIR}/*.cpp"
  "${CMAKE_CURRENT_SOURCE_DIR}/../common/*.cpp")
target_sources(${RN_TIZEN_LIBRARY_TARGET} PRIVATE ${_gl_film_sources})
target_include_directories(${RN_TIZEN_LIBRARY_TARGET} PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/../common")
target_compile_definitions(${RN_TIZEN_LIBRARY_TARGET} PRIVATE GL_FILM_EVAS)
target_link_tizen_libraries(${RN_TIZEN_LIBRARY_TARGET} evas ecore)
