#include <vector>
#include <cmath>
#include <cstring>
#include <emmintrin.h>
#include <pmmintrin.h>
#include <xmmintrin.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

struct alignas(16) Particle {
    float pos[4];
    float prev[4];
    float invMass;
    float padding[3];
};

struct alignas(16) DistanceConstraint {
    int i1, i2;
    float restLen;
    float stiffness;
    float padding[2];
};

struct alignas(16) BendConstraint {
    int t1[3], t2[3];
    float restAngle;
    float stiffness;
    float padding[2];
};

struct alignas(16) SimState {
    float gravity[4];
    float damping;
    int subSteps;
    float wind[4];
    float collisionRadius;
    int pad[2];
};

class ClothSolver {
    std::vector<Particle, alignas(16) std::allocator<Particle>> particles;
    std::vector<DistanceConstraint, alignas(16) std::allocator<DistanceConstraint>> distanceConstraints;
    std::vector<BendConstraint, alignas(16) std::allocator<BendConstraint>> bendConstraints;
    SimState state;
    int gridWidth, gridHeight;

public:
    ClothSolver() {
        state.gravity[0] = 0.0f; state.gravity[1] = -9.81f; state.gravity[2] = 0.0f; state.gravity[3] = 0.0f;
        state.damping = 0.99f;
        state.subSteps = 3;
        state.wind[0] = 0.5f; state.wind[1] = 0.0f; state.wind[2] = 0.3f; state.wind[3] = 0.0f;
        state.collisionRadius = 0.5f;
    }

    void createGrid(int width, int height, float spacing) {
        gridWidth = width;
        gridHeight = height;
        particles.clear();
        particles.reserve(width * height);

        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                Particle p;
                float px = (x - width * 0.5f) * spacing;
                float py = 0.0f;
                float pz = (y - height * 0.5f) * spacing;
                p.pos[0] = px; p.pos[1] = py; p.pos[2] = pz; p.pos[3] = 0.0f;
                p.prev[0] = px; p.prev[1] = py; p.prev[2] = pz; p.prev[3] = 0.0f;
                p.invMass = (y == 0 && (x == 0 || x == width - 1)) ? 0.0f : 1.0f;
                p.padding[0] = 0.0f; p.padding[1] = 0.0f; p.padding[2] = 0.0f;
                particles.push_back(p);
            }
        }

        distanceConstraints.clear();
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                int idx = y * width + x;
                if (x < width - 1) {
                    int right = y * width + (x + 1);
                    distanceConstraints.push_back({idx, right, spacing, 0.8f, 0.0f, 0.0f});
                }
                if (y < height - 1) {
                    int down = (y + 1) * width + x;
                    distanceConstraints.push_back({idx, down, spacing, 0.8f, 0.0f, 0.0f});
                }
                if (x < width - 1 && y < height - 1) {
                    int diag = (y + 1) * width + (x + 1);
                    float diagLen = spacing * 1.41421356f;
                    distanceConstraints.push_back({idx, diag, diagLen, 0.4f, 0.0f, 0.0f});
                }
            }
        }

        bendConstraints.clear();
        for (int y = 0; y < height - 2; y++) {
            for (int x = 0; x < width - 2; x++) {
                int t1a = y * width + x;
                int t1b = y * width + (x + 1);
                int t1c = (y + 1) * width + x;
                int t2a = y * width + (x + 1);
                int t2b = (y + 1) * width + (x + 1);
                int t2c = (y + 1) * width + x;
                bendConstraints.push_back({{t1a, t1b, t1c}, {t2a, t2b, t2c}, 0.0f, 0.5f, 0.0f, 0.0f});
            }
        }
    }

    void simulate(float dt) {
        float subDt = dt / state.subSteps;

        for (int step = 0; step < state.subSteps; step++) {
            applyExternalForces(subDt);
            dampVelocities();
            solveDistanceConstraintsSimd();
            solveBendConstraints();
            updatePositions(subDt);
            resolveCollisions();
        }
    }

    void applyExternalForces(float dt) {
        __m128 grav = _mm_load_ps(state.gravity);
        __m128 damp = _mm_set1_ps(state.damping);
        __m128 wind = _mm_load_ps(state.wind);
        __m128 dtVec = _mm_set1_ps(dt);
        __m128 one = _mm_set1_ps(1.0f);

        for (size_t i = 0; i < particles.size(); i++) {
            Particle& p = particles[i];
            if (p.invMass == 0.0f) continue;

            __m128 vel = _mm_sub_ps(_mm_load_ps(p.pos), _mm_load_ps(p.prev));
            vel = _mm_mul_ps(vel, damp);
            __m128 acc = _mm_mul_ps(grav, _mm_set1_ps(p.invMass > 0.0f ? 1.0f : 0.0f));
            acc = _mm_add_ps(acc, _mm_mul_ps(wind, _mm_set1_ps(p.invMass)));
            __m128 newVel = _mm_add_ps(vel, _mm_mul_ps(acc, dtVec));

            _mm_store_ps(p.prev, _mm_load_ps(p.pos));
            _mm_store_ps(p.pos, _mm_add_ps(_mm_load_ps(p.pos), _mm_mul_ps(newVel, dtVec)));
        }
    }

    void dampVelocities() {
        for (size_t i = 0; i < particles.size(); i++) {
            Particle& p = particles[i];
            if (p.invMass == 0.0f) continue;
            __m128 vel = _mm_sub_ps(_mm_load_ps(p.pos), _mm_load_ps(p.prev));
            __m128 damped = _mm_mul_ps(vel, _mm_set1_ps(0.99f));
            _mm_store_ps(p.pos, _mm_add_ps(_mm_load_ps(p.prev), damped));
        }
    }

    void solveDistanceConstraintsSimd() {
        __m128 stiff4 = _mm_set1_ps(0.8f);
        size_t count = distanceConstraints.size();
        size_t simdCount = (count / 4) * 4;

        for (size_t i = 0; i < simdCount; i += 4) {
            __m128i i1 = _mm_set_epi32(
                distanceConstraints[i + 3].i1,
                distanceConstraints[i + 2].i1,
                distanceConstraints[i + 1].i1,
                distanceConstraints[i + 0].i1
            );
            __m128i i2 = _mm_set_epi32(
                distanceConstraints[i + 3].i2,
                distanceConstraints[i + 2].i2,
                distanceConstraints[i + 1].i2,
                distanceConstraints[i + 0].i2
            );

            for (int lane = 0; lane < 4; lane++) {
                int idx1 = ((int*)&i1)[lane];
                int idx2 = ((int*)&i2)[lane];
                Particle& p1 = particles[idx1];
                Particle& p2 = particles[idx2];
                float restLen = distanceConstraints[i + lane].restLen;

                __m128 p1Pos = _mm_load_ps(p1.pos);
                __m128 p2Pos = _mm_load_ps(p2.pos);
                __m128 diff = _mm_sub_ps(p2Pos, p1Pos);
                __m128 diffSq = _mm_mul_ps(diff, diff);
                float dist = _mm_cvtss_f32(_mm_sqrt_ss(
                    _mm_add_ss(_mm_add_ss(_mm_add_ss(
                        _mm_shuffle_ps(diffSq, diffSq, 0x00),
                        _mm_shuffle_ps(diffSq, diffSq, 0x55)),
                        _mm_shuffle_ps(diffSq, diffSq, 0xAA)),
                    _mm_set_ss(1e-8f)));

                float w1 = p1.invMass;
                float w2 = p2.invMass;
                float wSum = w1 + w2;
                if (wSum < 1e-8f) continue;

                float correction = (dist - restLen) / dist * 0.8f;
                float cx = diff[0] * correction;
                float cy = diff[1] * correction;
                float cz = diff[2] * correction;

                p1.pos[0] += cx * w1;
                p1.pos[1] += cy * w1;
                p1.pos[2] += cz * w1;
                p2.pos[0] -= cx * w2;
                p2.pos[1] -= cy * w2;
                p2.pos[2] -= cz * w2;
            }
        }

        for (size_t i = simdCount; i < count; i++) {
            auto& c = distanceConstraints[i];
            Particle& p1 = particles[c.i1];
            Particle& p2 = particles[c.i2];

            __m128 p1Pos = _mm_load_ps(p1.pos);
            __m128 p2Pos = _mm_load_ps(p2.pos);
            __m128 diff = _mm_sub_ps(p2Pos, p1Pos);
            __m128 diffSq = _mm_mul_ps(diff, diff);
            float dist = _mm_cvtss_f32(_mm_sqrt_ss(
                _mm_add_ss(_mm_add_ss(_mm_add_ss(
                    _mm_shuffle_ps(diffSq, diffSq, 0x00),
                    _mm_shuffle_ps(diffSq, diffSq, 0x55)),
                    _mm_shuffle_ps(diffSq, diffSq, 0xAA)),
                _mm_set_ss(1e-8f)));

            float w1 = p1.invMass;
            float w2 = p2.invMass;
            float wSum = w1 + w2;
            if (wSum < 1e-8f) continue;

            float correction = (dist - c.restLen) / dist * c.stiffness;
            float cx = diff[0] * correction;
            float cy = diff[1] * correction;
            float cz = diff[2] * correction;

            p1.pos[0] += cx * w1; p1.pos[1] += cy * w1; p1.pos[2] += cz * w1;
            p2.pos[0] -= cx * w2; p2.pos[1] -= cy * w2; p2.pos[2] -= cz * w2;
        }
    }

    void solveBendConstraints() {
        for (auto& bc : bendConstraints) {
            Particle& a = particles[bc.t1[0]];
            Particle& b = particles[bc.t1[1]];
            Particle& c = particles[bc.t1[2]];
            Particle& d = particles[bc.t2[1]];

            __m128 va = _mm_load_ps(a.pos);
            __m128 vb = _mm_load_ps(b.pos);
            __m128 vc = _mm_load_ps(c.pos);
            __m128 vd = _mm_load_ps(d.pos);

            __m128 ab = _mm_sub_ps(vb, va);
            __m128 ac = _mm_sub_ps(vc, va);
            __m128 db = _mm_sub_ps(vb, vd);
            __m128 dc = _mm_sub_ps(vc, vd);

            __m128 n1 = _mm_sub_ps(
                _mm_mul_ps(_mm_shuffle_ps(ab, ab, 0xC9), _mm_shuffle_ps(ac, ac, 0xD2)),
                _mm_mul_ps(_mm_shuffle_ps(ab, ab, 0xD2), _mm_shuffle_ps(ac, ac, 0xC9))
            );
            __m128 n2 = _mm_sub_ps(
                _mm_mul_ps(_mm_shuffle_ps(db, db, 0xC9), _mm_shuffle_ps(dc, dc, 0xD2)),
                _mm_mul_ps(_mm_shuffle_ps(db, db, 0xD2), _mm_shuffle_ps(dc, dc, 0xC9))
            );

            float mag1 = _mm_cvtss_f32(_mm_sqrt_ss(
                _mm_dp_ps(n1, n1, 0x7F)));
            float mag2 = _mm_cvtss_f32(_mm_sqrt_ss(
                _mm_dp_ps(n2, n2, 0x7F)));

            if (mag1 < 1e-8f || mag2 < 1e-8f) continue;

            float dot = _mm_cvtss_f32(_mm_dp_ps(n1, n2, 0x71)) / (mag1 * mag2);
            dot = fmaxf(-1.0f, fminf(1.0f, dot));
            float angle = acosf(dot);

            float correction = (angle - bc.restAngle) * bc.stiffness * 0.1f;
            __m128 axis = _mm_sub_ps(
                _mm_mul_ps(_mm_set1_ps(1.0f / mag1), n1),
                _mm_mul_ps(_mm_set1_ps(1.0f / mag2), n2)
            );

            float ax[4]; _mm_store_ps(ax, axis);
            float len = sqrtf(ax[0]*ax[0] + ax[1]*ax[1] + ax[2]*ax[2]);
            if (len < 1e-8f) continue;

            float invLen = 1.0f / len;
            a.pos[0] += ax[0] * invLen * correction * a.invMass;
            a.pos[1] += ax[1] * invLen * correction * a.invMass;
            a.pos[2] += ax[2] * invLen * correction * a.invMass;
            b.pos[0] -= ax[0] * invLen * correction * b.invMass;
            b.pos[1] -= ax[1] * invLen * correction * b.invMass;
            b.pos[2] -= ax[2] * invLen * correction * b.invMass;
        }
    }

    void updatePositions(float dt) {
        for (auto& p : particles) {
            if (p.invMass == 0.0f) continue;
            __m128 vel = _mm_mul_ps(
                _mm_sub_ps(_mm_load_ps(p.pos), _mm_load_ps(p.prev)),
                _mm_set1_ps(1.0f)
            );
            _mm_store_ps(p.prev, _mm_load_ps(p.pos));
            _mm_store_ps(p.pos, _mm_add_ps(_mm_load_ps(p.pos), vel));
        }
    }

    void resolveCollisions() {
        for (auto& p : particles) {
            if (p.invMass == 0.0f) continue;

            if (p.pos[1] < -2.0f) {
                p.pos[1] = -2.0f;
                p.prev[1] = p.pos[1] + (p.prev[1] - p.pos[1]) * 0.3f;
            }
            float bound = 5.0f;
            for (int j = 0; j < 3; j++) {
                if (p.pos[j] < -bound) {
                    p.pos[j] = -bound;
                    p.prev[j] = p.pos[j] + (p.prev[j] - p.pos[j]) * 0.3f;
                }
                if (p.pos[j] > bound) {
                    p.pos[j] = bound;
                    p.prev[j] = p.pos[j] + (p.prev[j] - p.pos[j]) * 0.3f;
                }
            }
        }
    }

    float* getParticles() { return &particles[0].pos[0]; }
    int getParticleCount() { return (int)particles.size(); }
    int getConstraintCount() { return (int)distanceConstraints.size(); }
};

extern "C" {
    ClothSolver* cloth_create(int width, int height, float spacing) {
        ClothSolver* solver = new ClothSolver();
        solver->createGrid(width, height, spacing);
        return solver;
    }

    void cloth_simulate(ClothSolver* solver, float dt) {
        solver->simulate(dt);
    }

    float* cloth_get_particles(ClothSolver* solver) {
        return solver->getParticles();
    }

    int cloth_get_particle_count(ClothSolver* solver) {
        return solver->getParticleCount();
    }

    void cloth_destroy(ClothSolver* solver) {
        delete solver;
    }
}
