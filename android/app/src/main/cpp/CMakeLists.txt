# =============================================================
# Dictado sin conexión: compila whisper.cpp y el puente JNI
# (libdictado.so) que usa DictadoPlugin para transcribir voz
# dentro del teléfono, sin Google ni internet.
# =============================================================
cmake_minimum_required(VERSION 3.22.1)
project(dictado LANGUAGES C CXX)

include(FetchContent)

# whisper.cpp estático dentro de libdictado.so, solo la librería (sin ejemplos ni pruebas).
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
# ARMv8.2 con producto punto y FP16: lo tienen los teléfonos desde ~2018.
# DictadoPlugin verifica estas capacidades antes de cargar la librería.
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)

FetchContent_Declare(
    whisper
    GIT_REPOSITORY https://github.com/ggml-org/whisper.cpp.git
    GIT_TAG        v1.9.6
    GIT_SHALLOW    TRUE
)
FetchContent_MakeAvailable(whisper)

add_library(dictado SHARED dictado_jni.cpp)
target_link_libraries(dictado PRIVATE whisper log)
target_compile_options(dictado PRIVATE -O3)
target_link_options(dictado PRIVATE -Wl,--gc-sections -Wl,--exclude-libs,ALL)
