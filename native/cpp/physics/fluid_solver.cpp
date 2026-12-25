#include <vector>
#include <cmath>
#include <algorithm>
#include <cstring>
#include <emmintrin.h>
#include <pmmintrin.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

struct alignas(16) FluidParticle {
    float pos[4];
    float vel[4];
    float density;
    float pressure;
    float mass;
    float padding;
};

class SPHFluidSolver {
    std::vector<FluidParticle, alignas(16) std::allocator<FluidParticle>> particles;
    float kernelRadius;
    float kernelRadiusSq;
    float restDensity;
    float gasConstant;
    float viscosity;
    float surfaceTension;
    float particleMass;
    float gravity[4];
    float bounds[6];
    float poly6Coeff;
    float spikyGradCoeff;
    float viscLaplacianCoeff;

public:
    SPHFluidSolver() {
        kernelRadius = 0.12f;
        kernelRadiusSq = kernelRadius * kernelRadius;
        restDensity = 1000.0f;
        gasConstant = 200.0f;
        viscosity = 0.02f;
        surfaceTension = 0.007f;
        particleMass = 0.02f;
        gravity[0] = 0.0f; gravity[1] = -9.81f; gravity[2] = 0.0f; gravity[3] = 0.0f;
        bounds[0] = -1.0f; bounds[1] = 1.0f;
        bounds[2] = -1.0f; bounds[3] = 1.0f;
        bounds[4] = -1.0f; bounds[5] = 1.0f;

        float h = kernelRadius;
        poly6Coeff = 315.0f / (64.0f * 3.14159265f * powf(h, 9.0f));
        spikyGradCoeff = -45.0f / (3.14159265f * powf(h, 6.0f));
        viscLaplacianCoeff = 45.0f / (3.14159265f * powf(h, 6.0f));
    }

    void emitParticles(float cx, float cy, float cz, int count) {
        int side = (int)ceilf(powf((float)count, 1.0f / 3.0f));
        float spacing = kernelRadius * 0.5f;
        int emitted = 0;

        for (int x = 0; x < side && emitted < count; x++) {
            for (int y = 0; y < side && emitted < count; y++) {
                for (int z = 0; z < side && emitted < count; z++) {
                    FluidParticle p;
                    p.pos[0] = cx + x * spacing;
                    p.pos[1] = cy + y * spacing;
                    p.pos[2] = cz + z * spacing;
                    p.pos[3] = 0.0f;
                    p.vel[0] = 0.0f; p.vel[1] = 0.0f; p.vel[2] = 0.0f; p.vel[3] = 0.0f;
                    p.density = 0.0f;
                    p.pressure = 0.0f;
                    p.mass = particleMass;
                    p.padding = 0.0f;
                    particles.push_back(p);
                    emitted++;
                }
            }
        }
    }

    void simulate(float dt) {
        computeDensitiesSimd();
        computeForcesSimd();
        integrate(dt);
        enforceBounds();
    }

    void computeDensitiesSimd() {
        size_t count = particles.size();

        for (size_t i = 0; i < count; i++) {
            float density = 0.0f;
            __m128 pi = _mm_load_ps(particles[i].pos);
            __m128 mi = _mm_set1_ps(particles[i].mass);

            for (size_t j = 0; j < count; j += 4) {
                size_t remaining = count - j;
                if (remaining < 4) {
                    for (size_t k = j; k < count; k++) {
                        if (i == k) {
                            density += poly6Coeff * kernelRadiusSq * kernelRadiusSq * kernelRadiusSq;
                            continue;
                        }
                        FluidParticle& pj = particles[k];
                        __m128 pjPos = _mm_load_ps(pj.pos);
                        __m128 diff = _mm_sub_ps(pi, pjPos);
                        float distSq = _mm_cvtss_f32(_mm_dp_ps(diff, diff, 0x71));
                        if (distSq < kernelRadiusSq && distSq > 1e-10f) {
                            float diffVal = kernelRadiusSq - distSq;
                            density += pj.mass * poly6Coeff * diffVal * diffVal * diffVal;
                        }
                    }
                    continue;
                }

                __m128 pj0 = _mm_load_ps(particles[j].pos);
                __m128 pj1 = _mm_load_ps(particles[j+1].pos);
                __m128 pj2 = _mm_load_ps(particles[j+2].pos);
                __m128 pj3 = _mm_load_ps(particles[j+3].pos);

                __m128 dif0 = _mm_sub_ps(pi, pj0);
                __m128 dif1 = _mm_sub_ps(pi, pj1);
                __m128 dif2 = _mm_sub_ps(pi, pj2);
                __m128 dif3 = _mm_sub_ps(pi, pj3);

                __m128 sq0 = _mm_dp_ps(dif0, dif0, 0x71);
                __m128 sq1 = _mm_dp_ps(dif1, dif1, 0x71);
                __m128 sq2 = _mm_dp_ps(dif2, dif2, 0x71);
                __m128 sq3 = _mm_dp_ps(dif3, dif3, 0x71);

                __m128 hsq = _mm_set1_ps(kernelRadiusSq);
                __m128 mask0 = _mm_cmplt_ss(sq0, hsq);
                __m128 mask1 = _mm_cmplt_ss(sq1, hsq);
                __m128 mask2 = _mm_cmplt_ss(sq2, hsq);
                __m128 mask3 = _mm_cmplt_ss(sq3, hsq);

                float d0 = _mm_cvtss_f32(sq0);
                float d1 = _mm_cvtss_f32(sq1);
                float d2 = _mm_cvtss_f32(sq2);
                float d3 = _mm_cvtss_f32(sq3);

                if (_mm_cvtss_f32(mask0) != 0 && d0 > 1e-10f) {
                    float dv = kernelRadiusSq - d0;
                    density += particleMass * poly6Coeff * dv * dv * dv;
                }
                if (_mm_cvtss_f32(mask1) != 0 && d1 > 1e-10f) {
                    float dv = kernelRadiusSq - d1;
                    density += particleMass * poly6Coeff * dv * dv * dv;
                }
                if (_mm_cvtss_f32(mask2) != 0 && d2 > 1e-10f) {
                    float dv = kernelRadiusSq - d2;
                    density += particleMass * poly6Coeff * dv * dv * dv;
                }
                if (_mm_cvtss_f32(mask3) != 0 && d3 > 1e-10f) {
                    float dv = kernelRadiusSq - d3;
                    density += particleMass * poly6Coeff * dv * dv * dv;
                }
            }

            if (i < count) {
                float selfContrib = poly6Coeff * kernelRadiusSq * kernelRadiusSq * kernelRadiusSq;
                density += particleMass * selfContrib;
            }

            particles[i].density = fmaxf(density, restDensity * 0.1f);
            particles[i].pressure = gasConstant * (particles[i].density - restDensity);
        }
    }

    void computeForcesSimd() {
        size_t count = particles.size();

        #pragma omp parallel for if(count > 256)
        for (int i = 0; i < (int)count; i++) {
            float pressureForce[4] = {0.0f, 0.0f, 0.0f, 0.0f};
            float viscosityForce[4] = {0.0f, 0.0f, 0.0f, 0.0f};
            __m128 pi = _mm_load_ps(particles[i].pos);
            __m128 vi = _mm_load_ps(particles[i].vel);

            for (int j = 0; j < (int)count; j++) {
                if (i == j) continue;

                __m128 pj = _mm_load_ps(particles[j].pos);
                __m128 diff = _mm_sub_ps(pi, pj);
                float distSq = _mm_cvtss_f32(_mm_dp_ps(diff, diff, 0x71));

                if (distSq >= kernelRadiusSq || distSq < 1e-10f) continue;

                float dist = sqrtf(distSq);
                float diffH = kernelRadius - dist;

                float spikyGrad = spikyGradCoeff * diffH * diffH / dist;
                float viscLaplacian = viscLaplacianCoeff * diffH;

                float pTerm = particles[j].mass *
                    (particles[i].pressure + particles[j].pressure) /
                    (2.0f * particles[j].density) * spikyGrad;

                __m128 pjTerm = _mm_mul_ps(
                    _mm_set1_ps(pTerm),
                    _mm_div_ps(diff, _mm_set1_ps(dist))
                );

                float vTerm = viscosity * particles[j].mass /
                    particles[j].density * viscLaplacian;

                __m128 vDiff = _mm_sub_ps(vi, _mm_load_ps(particles[j].vel));
                __m128 vjTerm = _mm_mul_ps(_mm_set1_ps(vTerm), vDiff);

                pressureForce[0] -= pjTerm[0];
                pressureForce[1] -= pjTerm[1];
                pressureForce[2] -= pjTerm[2];
                viscosityForce[0] += vjTerm[0];
                viscosityForce[1] += vjTerm[1];
                viscosityForce[2] += vjTerm[2];
            }

            float invDensity = 1.0f / particles[i].density;
            particles[i].vel[0] += (pressureForce[0] + viscosityForce[0] + gravity[0]) * invDensity;
            particles[i].vel[1] += (pressureForce[1] + viscosityForce[1] + gravity[1]) * invDensity;
            particles[i].vel[2] += (pressureForce[2] + viscosityForce[2] + gravity[2]) * invDensity;
        }
    }

    void integrate(float dt) {
        __m128 dtVec = _mm_set1_ps(dt);
        size_t count = particles.size();

        for (size_t i = 0; i < count; i++) {
            __m128 vel = _mm_load_ps(particles[i].vel);
            __m128 pos = _mm_load_ps(particles[i].pos);
            _mm_store_ps(particles[i].pos, _mm_add_ps(pos, _mm_mul_ps(vel, dtVec)));
        }
    }

    void enforceBounds() {
        size_t count = particles.size();
        for (size_t i = 0; i < count; i++) {
            for (int j = 0; j < 3; j++) {
                if (particles[i].pos[j] < bounds[j * 2]) {
                    particles[i].pos[j] = bounds[j * 2];
                    particles[i].vel[j] *= -0.3f;
                }
                if (particles[i].pos[j] > bounds[j * 2 + 1]) {
                    particles[i].pos[j] = bounds[j * 2 + 1];
                    particles[i].vel[j] *= -0.3f;
                }
            }
        }
    }

    float* getParticles() { return &particles[0].pos[0]; }
    int getParticleCount() { return (int)particles.size(); }
    void clear() { particles.clear(); }
};

extern "C" {
    SPHFluidSolver* fluid_create(float radius) {
        SPHFluidSolver* solver = new SPHFluidSolver();
        return solver;
    }

    void fluid_emit(SPHFluidSolver* solver, float x, float y, float z, int count) {
        solver->emitParticles(x, y, z, count);
    }

    void fluid_simulate(SPHFluidSolver* solver, float dt) {
        solver->simulate(dt);
    }

    float* fluid_get_particles(SPHFluidSolver* solver) {
        return solver->getParticles();
    }

    int fluid_get_particle_count(SPHFluidSolver* solver) {
        return solver->getParticleCount();
    }

    void fluid_clear(SPHFluidSolver* solver) {
        solver->clear();
    }

    void fluid_destroy(SPHFluidSolver* solver) {
        delete solver;
    }
}
