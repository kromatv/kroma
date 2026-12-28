cmake_minimum_required(VERSION 3.22)
project(gl-film LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

file(GLOB FILM CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/../common/*.cpp")

add_library(gl-film SHARED ${FILM} src/main/cpp/Reels.cpp)
target_include_directories(gl-film PRIVATE ../common)
target_compile_options(gl-film PRIVATE -fexperimental-library -O2 -Wall -Wextra -fvisibility=hidden -ffunction-sections)
target_link_options(gl-film PRIVATE -Wl,--gc-sections)
target_link_libraries(gl-film PRIVATE GLESv2)
