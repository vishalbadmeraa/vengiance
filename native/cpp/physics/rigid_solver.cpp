#include <vector>
#include <cmath>
#include <algorithm>
#include <cstring>
#include <emmintrin.h>
#include <pmmintrin.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

struct alignas(16) Vec3 {
    float x, y, z, w;
    Vec3() : x(0), y(0), z(0), w(0) {}
    Vec3(float x_, float y_, float z_) : x(x_), y(y_), z(z_), w(0) {}
};

struct alignas(16) Quat {
    float x, y, z, w;
    Quat() : x(0), y(0), z(0), w(1) {}
    Quat(float x_, float y_, float z_, float w_) : x(x_), y(y_), z(z_), w(w_) {}
};

struct alignas(16) Mat4 {
    float m[16];
    Mat4() { memset(m, 0, sizeof(m)); m[0] = m[5] = m[10] = m[15] = 1.0f; }
};

struct alignas(16) RigidBody {
    Vec3 position;
    Vec3 linearVelocity;
    Vec3 angularVelocity;
    Quat orientation;
    Quat prevOrientation;
    Vec3 forceAccum;
    Vec3 torqueAccum;
    float mass;
    float invMass;
    Mat4 inertiaTensor;
    Mat4 invInertiaTensor;
    float restitution;
    float friction;
    int shapeType;
    float shapeData[4];
    int active;
    int pad[3];
};

struct Contact {
    int bodyA;
    int bodyB;
    Vec3 point;
    Vec3 normal;
    float penetration;
    Vec3 localA;
    Vec3 localB;
};

struct AABB {
    Vec3 min;
    Vec3 max;
};

class RigidSolver {
    std::vector<RigidBody, alignas(16) std::allocator<RigidBody>> bodies;
    std::vector<Contact> contacts;
    Vec3 gravity;
    int maxIterations;
    float allowedPenetration;
    float biasFactor;
    float dt;

public:
    RigidSolver() {
        gravity = Vec3(0.0f, -9.81f, 0.0f);
        maxIterations = 20;
        allowedPenetration = 0.01f;
        biasFactor = 0.2f;
        dt = 1.0f / 60.0f;
    }

    int addSphere(float radius, float mass) {
        RigidBody body;
        body.position = Vec3(0, 0, 0);
        body.mass = mass;
        body.invMass = (mass > 0.0f) ? 1.0f / mass : 0.0f;
        body.shapeType = 0;
        body.shapeData[0] = radius;
        body.restitution = 0.5f;
        body.friction = 0.3f;
        body.active = 1;
        bodies.push_back(body);
        return (int)bodies.size() - 1;
    }

    int addBox(float hx, float hy, float hz, float mass) {
        RigidBody body;
        body.position = Vec3(0, 0, 0);
        body.mass = mass;
        body.invMass = (mass > 0.0f) ? 1.0f / mass : 0.0f;
        body.shapeType = 1;
        body.shapeData[0] = hx; body.shapeData[1] = hy; body.shapeData[2] = hz;
        body.restitution = 0.3f;
        body.friction = 0.5f;
        body.active = 1;

        float m = mass;
        body.inertiaTensor.m[0] = m * (hy*hy + hz*hz) / 12.0f;
        body.inertiaTensor.m[5] = m * (hx*hx + hz*hz) / 12.0f;
        body.inertiaTensor.m[10] = m * (hx*hx + hy*hy) / 12.0f;
        body.inertiaTensor.m[15] = 1.0f;
        if (m > 0) {
            body.invInertiaTensor.m[0] = 1.0f / body.inertiaTensor.m[0];
            body.invInertiaTensor.m[5] = 1.0f / body.inertiaTensor.m[5];
            body.invInertiaTensor.m[10] = 1.0f / body.inertiaTensor.m[10];
            body.invInertiaTensor.m[15] = 1.0f;
        }
        bodies.push_back(body);
        return (int)bodies.size() - 1;
    }

    void simulate(float dt_) {
        dt = dt_;
        contacts.clear();

        integrateForces();
        broadPhase();
        narrowPhase();
        resolveContacts();
        integrateVelocities();
        updateTransforms();
    }

    void integrateForces() {
        for (auto& body : bodies) {
            if (!body.active || body.invMass == 0.0f) continue;
            body.linearVelocity.x += body.forceAccum.x * body.invMass * dt;
            body.linearVelocity.y += (body.forceAccum.y * body.invMass + gravity.y) * dt;
            body.linearVelocity.z += body.forceAccum.z * body.invMass * dt;

            Vec3 angVel = body.angularVelocity;
            Vec3 torque = body.torqueAccum;
            body.angularVelocity.x += torque.x * body.invInertiaTensor.m[0] * dt;
            body.angularVelocity.y += torque.y * body.invInertiaTensor.m[5] * dt;
            body.angularVelocity.z += torque.z * body.invInertiaTensor.m[10] * dt;

            __m128 vel = _mm_loadu_ps(&body.linearVelocity.x);
            __m128 damp = _mm_set1_ps(0.997f);
            _mm_storeu_ps(&body.linearVelocity.x, _mm_mul_ps(vel, damp));
            _mm_storeu_ps(&body.angularVelocity.x,
                _mm_mul_ps(_mm_loadu_ps(&body.angularVelocity.x), damp));

            body.forceAccum = Vec3();
            body.torqueAccum = Vec3();
        }
    }

    AABB getBodyAABB(const RigidBody& body) const {
        AABB aabb;
        if (body.shapeType == 0) {
            float r = body.shapeData[0];
            aabb.min = Vec3(body.position.x - r, body.position.y - r, body.position.z - r);
            aabb.max = Vec3(body.position.x + r, body.position.y + r, body.position.z + r);
        } else {
            float hx = body.shapeData[0], hy = body.shapeData[1], hz = body.shapeData[2];
            aabb.min = Vec3(body.position.x - hx, body.position.y - hy, body.position.z - hz);
            aabb.max = Vec3(body.position.x + hx, body.position.y + hy, body.position.z + hz);
        }
        return aabb;
    }

    void broadPhase() {
        int count = (int)bodies.size();
        for (int i = 0; i < count; i++) {
            if (!bodies[i].active) continue;
            AABB a = getBodyAABB(bodies[i]);
            for (int j = i + 1; j < count; j++) {
                if (!bodies[j].active) continue;
                AABB b = getBodyAABB(bodies[j]);

                __m128 aMin = _mm_loadu_ps(&a.min.x);
                __m128 aMax = _mm_loadu_ps(&a.max.x);
                __m128 bMin = _mm_loadu_ps(&b.min.x);
                __m128 bMax = _mm_loadu_ps(&b.max.x);

                __m128 overlap1 = _mm_cmple_ps(aMin, bMax);
                __m128 overlap2 = _mm_cmple_ps(bMin, aMax);
                __m128 overlap = _mm_and_ps(overlap1, overlap2);

                int mask = _mm_movemask_ps(overlap);
                if ((mask & 0x07) == 0x07) {
                    narrowPhasePair(i, j);
                }
            }
        }
    }

    void narrowPhase() {}

    void narrowPhasePair(int i, int j) {
        RigidBody& ba = bodies[i];
        RigidBody& bb = bodies[j];

        if (ba.shapeType == 0 && bb.shapeType == 0) {
            sphereSphereCollision(i, j);
        } else if (ba.shapeType == 1 && bb.shapeType == 1) {
            boxBoxCollision(i, j);
        } else if (ba.shapeType == 0 && bb.shapeType == 1) {
            sphereBoxCollision(i, j);
        } else if (ba.shapeType == 1 && bb.shapeType == 0) {
            sphereBoxCollision(j, i);
        }
    }

    void sphereSphereCollision(int i, int j) {
        RigidBody& ba = bodies[i];
        RigidBody& bb = bodies[j];
        float ra = ba.shapeData[0], rb = bb.shapeData[0];

        __m128 pa = _mm_loadu_ps(&ba.position.x);
        __m128 pb = _mm_loadu_ps(&bb.position.x);
        __m128 diff = _mm_sub_ps(pa, pb);
        float distSq = _mm_cvtss_f32(_mm_dp_ps(diff, diff, 0x71));
        float sumR = ra + rb;

        if (distSq < sumR * sumR && distSq > 1e-10f) {
            float dist = sqrtf(distSq);
            Contact c;
            c.bodyA = i; c.bodyB = j;
            c.normal = Vec3(diff.x / dist, diff.y / dist, diff.z / dist);
            c.penetration = sumR - dist;
            float mid = 0.5f * (ba.position.x + bb.position.x);
            c.point = Vec3(mid, mid, mid);
            c.localA = Vec3();
            c.localB = Vec3();
            contacts.push_back(c);
        }
    }

    void boxBoxCollision(int i, int j) {
        RigidBody& ba = bodies[i];
        RigidBody& bb = bodies[j];

        __m128 pa = _mm_loadu_ps(&ba.position.x);
        __m128 pb = _mm_loadu_ps(&bb.position.x);
        __m128 diff = _mm_sub_ps(pa, pb);

        float hax = ba.shapeData[0], hay = ba.shapeData[1], haz = ba.shapeData[2];
        float hbx = bb.shapeData[0], hby = bb.shapeData[1], hbz = bb.shapeData[2];

        float overlapX = hax + hbx - fabsf(diff.x);
        float overlapY = hay + hby - fabsf(diff.y);
        float overlapZ = haz + hbz - fabsf(diff.z);

        if (overlapX > 0 && overlapY > 0 && overlapZ > 0) {
            Contact c;
            c.bodyA = i; c.bodyB = j;

            if (overlapX < overlapY && overlapX < overlapZ) {
                c.normal = Vec3(diff.x > 0 ? 1.0f : -1.0f, 0, 0);
                c.penetration = overlapX;
            } else if (overlapY < overlapZ) {
                c.normal = Vec3(0, diff.y > 0 ? 1.0f : -1.0f, 0);
                c.penetration = overlapY;
            } else {
                c.normal = Vec3(0, 0, diff.z > 0 ? 1.0f : -1.0f);
                c.penetration = overlapZ;
            }

            c.point = Vec3(0.5f * (pa.x + pb.x), 0.5f * (pa.y + pb.y), 0.5f * (pa.z + pb.z));
            contacts.push_back(c);
        }
    }

    void sphereBoxCollision(int sphere, int box) {
        RigidBody& sb = bodies[sphere];
        RigidBody& bb = bodies[box];
        float r = sb.shapeData[0];

        float hx = bb.shapeData[0], hy = bb.shapeData[1], hz = bb.shapeData[2];
        float closestX = fmaxf(bb.position.x - hx, fminf(sb.position.x, bb.position.x + hx));
        float closestY = fmaxf(bb.position.y - hy, fminf(sb.position.y, bb.position.y + hy));
        float closestZ = fmaxf(bb.position.z - hz, fminf(sb.position.z, bb.position.z + hz));

        float dx = sb.position.x - closestX;
        float dy = sb.position.y - closestY;
        float dz = sb.position.z - closestZ;
        float distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < r * r && distSq > 1e-10f) {
            Contact c;
            c.bodyA = sphere; c.bodyB = box;
            float dist = sqrtf(distSq);
            c.normal = Vec3(dx / dist, dy / dist, dz / dist);
            c.penetration = r - dist;
            c.point = Vec3(closestX, closestY, closestZ);
            contacts.push_back(c);
        }
    }

    void resolveContacts() {
        for (int iter = 0; iter < maxIterations; iter++) {
            for (auto& c : contacts) {
                RigidBody& ba = bodies[c.bodyA];
                RigidBody& bb = bodies[c.bodyB];
                float totalInvMass = ba.invMass + bb.invMass;
                if (totalInvMass == 0.0f) continue;

                __m128 n = _mm_loadu_ps(&c.normal.x);
                float relVelX = ba.linearVelocity.x - bb.linearVelocity.x;
                float relVelY = ba.linearVelocity.y - bb.linearVelocity.y;
                float relVelZ = ba.linearVelocity.z - bb.linearVelocity.z;
                __m128 relV = _mm_set_ps(0, relVelZ, relVelY, relVelX);
                float vn = _mm_cvtss_f32(_mm_dp_ps(relV, n, 0x71));

                float bias = -biasFactor / dt * fmaxf(0.0f, c.penetration - allowedPenetration);
                float e = fminf(ba.restitution, bb.restitution);
                float denom = totalInvMass;

                float jn = -(vn + bias) / denom;

                float jnMax = 1e6f;
                float jnNew = fmaxf(0.0f, jn);
                jnNew = fminf(jnMax, jnNew);

                __m128 impulse = _mm_mul_ps(n, _mm_set1_ps(jnNew));
                ba.linearVelocity.x += impulse[0] * ba.invMass;
                ba.linearVelocity.y += impulse[1] * ba.invMass;
                ba.linearVelocity.z += impulse[2] * ba.invMass;
                bb.linearVelocity.x -= impulse[0] * bb.invMass;
                bb.linearVelocity.y -= impulse[1] * bb.invMass;
                bb.linearVelocity.z -= impulse[2] * bb.invMass;

                float frictionCoeff = sqrtf(ba.friction * bb.friction);
                if (frictionCoeff > 0.0f) {
                    __m128 tangent = _mm_sub_ps(
                        relV,
                        _mm_mul_ps(n, _mm_set1_ps(vn))
                    );
                    float tLen = _mm_cvtss_f32(_mm_sqrt_ss(
                        _mm_dp_ps(tangent, tangent, 0x71)));
                    if (tLen > 1e-6f) {
                        __m128 tDir = _mm_div_ps(tangent, _mm_set1_ps(tLen));
                        float vt = _mm_cvtss_f32(_mm_dp_ps(relV, tDir, 0x71));
                        float jt = -vt / denom;
                        jt = fmaxf(-frictionCoeff * jnNew, fminf(frictionCoeff * jnNew, jt));
                        __m128 frictionImp = _mm_mul_ps(tDir, _mm_set1_ps(jt));
                        ba.linearVelocity.x += frictionImp[0] * ba.invMass;
                        ba.linearVelocity.y += frictionImp[1] * ba.invMass;
                        ba.linearVelocity.z += frictionImp[2] * ba.invMass;
                        bb.linearVelocity.x -= frictionImp[0] * bb.invMass;
                        bb.linearVelocity.y -= frictionImp[1] * bb.invMass;
                        bb.linearVelocity.z -= frictionImp[2] * bb.invMass;
                    }
                }
            }
        }
    }

    void integrateVelocities() {
        for (auto& body : bodies) {
            if (!body.active) continue;
            body.position.x += body.linearVelocity.x * dt;
            body.position.y += body.linearVelocity.y * dt;
            body.position.z += body.linearVelocity.z * dt;

            if (body.angularVelocity.x != 0 || body.angularVelocity.y != 0 || body.angularVelocity.z != 0) {
                Vec3 av = body.angularVelocity;
                float angle = sqrtf(av.x * av.x + av.y * av.y + av.z * av.z) * dt;
                if (angle > 1e-8f) {
                    float s = sinf(angle * 0.5f) / (angle / dt);
                    Quat dq(av.x * s * dt, av.y * s * dt, av.z * s * dt, cosf(angle * 0.5f));
                    Quat o = body.orientation;
                    body.orientation = Quat(
                        o.w * dq.x + o.x * dq.w + o.y * dq.z - o.z * dq.y,
                        o.w * dq.y - o.x * dq.z + o.y * dq.w + o.z * dq.x,
                        o.w * dq.z + o.x * dq.y - o.y * dq.x + o.z * dq.w,
                        o.w * dq.w - o.x * dq.x - o.y * dq.y - o.z * dq.z
                    );

                    float len = sqrtf(body.orientation.x * body.orientation.x +
                        body.orientation.y * body.orientation.y +
                        body.orientation.z * body.orientation.z +
                        body.orientation.w * body.orientation.w);
                    if (len > 1e-8f) {
                        body.orientation.x /= len;
                        body.orientation.y /= len;
                        body.orientation.z /= len;
                        body.orientation.w /= len;
                    }
                }
            }
        }
    }

    void updateTransforms() {
        for (auto& body : bodies) {
            if (!body.active) continue;
            body.prevOrientation = body.orientation;
        }
    }

    void applyForce(int bodyIdx, float fx, float fy, float fz) {
        if (bodyIdx < 0 || bodyIdx >= (int)bodies.size()) return;
        bodies[bodyIdx].forceAccum.x += fx;
        bodies[bodyIdx].forceAccum.y += fy;
        bodies[bodyIdx].forceAccum.z += fz;
    }

    void setBodyPosition(int bodyIdx, float x, float y, float z) {
        if (bodyIdx < 0 || bodyIdx >= (int)bodies.size()) return;
        bodies[bodyIdx].position = Vec3(x, y, z);
    }

    RigidBody* getBody(int idx) { if (idx < 0 || idx >= (int)bodies.size()) return nullptr; return &bodies[idx]; }
    int getBodyCount() { return (int)bodies.size(); }
    int getContactCount() { return (int)contacts.size(); }
    Contact* getContact(int idx) { if (idx < 0 || idx >= (int)contacts.size()) return nullptr; return &contacts[idx]; }
};

extern "C" {
    RigidSolver* rigid_create() {
        return new RigidSolver();
    }

    int rigid_add_sphere(RigidSolver* solver, float radius, float mass) {
        return solver->addSphere(radius, mass);
    }

    int rigid_add_box(RigidSolver* solver, float hx, float hy, float hz, float mass) {
        return solver->addBox(hx, hy, hz, mass);
    }

    void rigid_simulate(RigidSolver* solver, float dt) {
        solver->simulate(dt);
    }

    void rigid_apply_force(RigidSolver* solver, int idx, float fx, float fy, float fz) {
        solver->applyForce(idx, fx, fy, fz);
    }

    void rigid_set_position(RigidSolver* solver, int idx, float x, float y, float z) {
        solver->setBodyPosition(idx, x, y, z);
    }

    float rigid_get_x(RigidSolver* solver, int idx) {
        RigidBody* b = solver->getBody(idx);
        return b ? b->position.x : 0;
    }

    float rigid_get_y(RigidSolver* solver, int idx) {
        RigidBody* b = solver->getBody(idx);
        return b ? b->position.y : 0;
    }

    float rigid_get_z(RigidSolver* solver, int idx) {
        RigidBody* b = solver->getBody(idx);
        return b ? b->position.z : 0;
    }

    int rigid_get_count(RigidSolver* solver) {
        return solver->getBodyCount();
    }

    void rigid_destroy(RigidSolver* solver) {
        delete solver;
    }
}
