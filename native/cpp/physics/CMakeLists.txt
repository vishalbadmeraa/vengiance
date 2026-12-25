cmake_minimum_required(VERSION 3.20)
project(vengiance-physics VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(BUILD_WASM "Build for WebAssembly with Emscripten" OFF)
option(BUILD_NATIVE "Build native shared library" ON)

set(PHYSICS_SOURCES
    cloth_solver.cpp
    fluid_solver.cpp
    rigid_solver.cpp
    bvh_builder.cpp
    pathtracer_kernel.cpp
)

set(PHYSICS_HEADERS
    ${CMAKE_CURRENT_SOURCE_DIR}
)

if(BUILD_WASM)
    set(CMAKE_EXECUTABLE_SUFFIX ".wasm")
    add_executable(vengiance-physics-wasm ${PHYSICS_SOURCES})

    target_compile_options(vengiance-physics-wasm PRIVATE
        -O3
        -msimd128
        -msse2
        -ffast-math
        -flto
        -fvisibility=hidden
        "SHELL:-s WASM=1"
        "SHELL:-s EXPORTED_FUNCTIONS=['_cloth_create','_cloth_simulate','_cloth_get_particles','_cloth_get_particle_count','_cloth_destroy','_fluid_create','_fluid_emit','_fluid_simulate','_fluid_get_particles','_fluid_get_particle_count','_fluid_clear','_fluid_destroy','_rigid_create','_rigid_add_sphere','_rigid_add_box','_rigid_simulate','_rigid_apply_force','_rigid_set_position','_rigid_get_x','_rigid_get_y','_rigid_get_z','_rigid_get_count','_rigid_destroy','_bvh_create','_bvh_build','_bvh_traverse','_bvh_destroy','_pt_create','_pt_render','_pt_set_samples','_pt_set_bounces','_pt_destroy']"
        "SHELL:-s EXPORTED_RUNTIME_METHODS=['ccall','getValue']"
        "SHELL:-s ALLOW_MEMORY_GROWTH=1"
        "SHELL:-s MAXIMUM_MEMORY=512MB"
        "SHELL:-s TOTAL_STACK=256KB"
        "SHELL:-s FILESYSTEM=0"
        "SHELL:-s MODULARIZE=1"
        "SHELL:-s EXPORT_NAME=VengiancePhysics"
    )

    target_link_options(vengiance-physics-wasm PRIVATE
        -O3
        --closure 1
        "SHELL:-s WASM=1"
        "SHELL:-s EXPORTED_FUNCTIONS=['_cloth_create','_cloth_simulate','_cloth_get_particles','_cloth_get_particle_count','_cloth_destroy','_fluid_create','_fluid_emit','_fluid_simulate','_fluid_get_particles','_fluid_get_particle_count','_fluid_clear','_fluid_destroy','_rigid_create','_rigid_add_sphere','_rigid_add_box','_rigid_simulate','_rigid_apply_force','_rigid_set_position','_rigid_get_x','_rigid_get_y','_rigid_get_z','_rigid_get_count','_rigid_destroy','_bvh_create','_bvh_build','_bvh_traverse','_bvh_destroy','_pt_create','_pt_render','_pt_set_samples','_pt_set_bounces','_pt_destroy']"
        "SHELL:-s EXPORTED_RUNTIME_METHODS=['ccall','getValue']"
        "SHELL:-s ALLOW_MEMORY_GROWTH=1"
        "SHELL:-s FILESYSTEM=0"
        "SHELL:-s MODULARIZE=1"
        "SHELL:-s EXPORT_NAME=VengiancePhysics"
    )

    target_include_directories(vengiance-physics-wasm PRIVATE ${PHYSICS_HEADERS})

elseif(BUILD_NATIVE)
    if(MSVC)
        set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded")
        add_compile_options(/O2 /arch:AVX2 /fp:fast /GS-)
    else()
        add_compile_options(-O3 -mavx2 -msse4.2 -ffast-math -flto -fPIC)
    endif()

    add_library(vengiance-physics SHARED ${PHYSICS_SOURCES})
    target_include_directories(vengiance-physics PRIVATE ${PHYSICS_HEADERS})

    if(NOT MSVC)
        target_link_options(vengiance-physics PRIVATE -flto)
    endif()

    add_executable(vengiance-physics-test
        ${PHYSICS_SOURCES}
    )
    target_compile_definitions(vengiance-physics-test PRIVATE BUILD_TESTING)
    target_include_directories(vengiance-physics-test PRIVATE ${PHYSICS_HEADERS})
endif()

if(BUILD_WASM)
    message(STATUS "Building for WebAssembly (Emscripten)")
elseif(BUILD_NATIVE)
    message(STATUS "Building native library")
endif()
