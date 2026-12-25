#include <vector>
#include <cmath>
#include <cstring>
#include <cstdlib>
#include <algorithm>
#include <emmintrin.h>
#include <pmmintrin.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif

struct alignas(16) Vec3 {
    float x, y, z, w;
    Vec3() : x(0), y(0), z(0), w(0) {}
    Vec3(float x_, float y_, float z_) : x(x_), y(y_), z(z_), w(0) {}
    Vec3 operator+(const Vec3& o) const { return Vec3(x + o.x, y + o.y, z + o.z); }
    Vec3 operator-(const Vec3& o) const { return Vec3(x - o.x, y - o.y, z - o.z); }
    Vec3 operator*(float s) const { return Vec3(x * s, y * s, z * s); }
    Vec3 operator*(const Vec3& o) const { return Vec3(x * o.x, y * o.y, z * o.z); }
    Vec3 operator/(float s) const { float inv = 1.0f / s; return Vec3(x * inv, y * inv, z * inv); }
    float dot(const Vec3& o) const { return x * o.x + y * o.y + z * o.z; }
    Vec3 cross(const Vec3& o) const {
        return Vec3(y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x);
    }
    float length() const { return sqrtf(x * x + y * y + z * z); }
    Vec3 normalized() const { float l = length(); return l > 1e-8f ? *this / l : Vec3(); }
};

struct alignas(16) Ray {
    Vec3 origin, direction;
    float tMin, tMax;
    Ray() : tMin(0.001f), tMax(1e30f) {}
};

struct alignas(16) HitInfo {
    Vec3 point;
    Vec3 normal;
    Vec3 albedo;
    float t;
    int materialId;
    float u, v;
};

struct alignas(16) Material {
    Vec3 albedo;
    Vec3 emission;
    float roughness;
    float metalness;
    float ior;
    float pad;
};

struct alignas(16) Sphere {
    Vec3 center;
    float radius;
    int materialId;
    float pad[2];
};

struct alignas(16) Camera {
    Vec3 position;
    Vec3 target;
    Vec3 up;
    float fov;
    float aspect;
    float pad[2];
};

class PathTracer {
    std::vector<Sphere> spheres;
    std::vector<Material> materials;
    Camera camera;
    int maxBounces;
    int samplesPerPixel;

public:
    PathTracer() : maxBounces(8), samplesPerPixel(4) {
        camera.position = Vec3(0, 2, 5);
        camera.target = Vec3(0, 0, 0);
        camera.up = Vec3(0, 1, 0);
        camera.fov = 45.0f;
        camera.aspect = 1.777f;
    }

    void addMaterial(const Vec3& albedo, const Vec3& emission,
                     float roughness, float metalness, float ior) {
        Material m;
        m.albedo = albedo; m.emission = emission;
        m.roughness = roughness; m.metalness = metalness;
        m.ior = ior; m.pad = 0;
        materials.push_back(m);
    }

    void addSphere(float x, float y, float z, float radius, int matId) {
        Sphere s;
        s.center = Vec3(x, y, z); s.radius = radius;
        s.materialId = matId; s.pad[0] = 0; s.pad[1] = 0;
        spheres.push_back(s);
    }

    void setupDefaultScene() {
        addMaterial(Vec3(0.8f, 0.3f, 0.3f), Vec3(), 0.3f, 0.0f, 1.5f);
        addMaterial(Vec3(0.3f, 0.8f, 0.3f), Vec3(), 0.1f, 0.7f, 2.0f);
        addMaterial(Vec3(0.8f, 0.8f, 0.8f), Vec3(), 0.5f, 0.0f, 1.5f);
        addMaterial(Vec3(0.0f, 0.0f, 0.0f), Vec3(15.0f, 12.0f, 8.0f), 0.0f, 0.0f, 1.0f);

        addSphere(0.0f, 0.0f, 0.0f, 1.0f, 0);
        addSphere(-2.0f, 0.5f, 0.0f, 1.5f, 1);
        addSphere(2.5f, -0.2f, 0.0f, 0.8f, 2);
        addSphere(0.0f, 3.0f, 0.0f, 0.5f, 3);
    }

    bool intersectSphere(const Ray& ray, const Sphere& sphere, HitInfo& hit) const {
        Vec3 oc = ray.origin - sphere.center;
        float a = ray.direction.dot(ray.direction);
        float b = 2.0f * oc.dot(ray.direction);
        float c = oc.dot(oc) - sphere.radius * sphere.radius;
        float disc = b * b - 4.0f * a * c;

        if (disc < 0.0f) return false;

        float sqrtDisc = sqrtf(disc);
        float t = (-b - sqrtDisc) / (2.0f * a);
        if (t < ray.tMin || t > ray.tMax) {
            t = (-b + sqrtDisc) / (2.0f * a);
            if (t < ray.tMin || t > ray.tMax) return false;
        }

        hit.t = t;
        hit.point = ray.origin + ray.direction * t;
        hit.normal = (hit.point - sphere.center).normalized();
        hit.materialId = sphere.materialId;
        return true;
    }

    bool intersectScene(const Ray& ray, HitInfo& hit) const {
        bool hitAny = false;
        float closest = ray.tMax;

        for (const auto& sphere : spheres) {
            HitInfo tempHit;
            tempHit.t = 1e30f;
            if (intersectSphere(ray, sphere, tempHit) && tempHit.t < closest) {
                closest = tempHit.t;
                hit = tempHit;
                hitAny = true;
            }
        }
        return hitAny;
    }

    float randomFloat(unsigned int& seed) const {
        seed = seed * 1664525u + 1013904223u;
        return (seed & 0x00FFFFFF) / 16777216.0f;
    }

    Vec3 randomUnitVector(unsigned int& seed) const {
        float theta = 2.0f * 3.14159265f * randomFloat(seed);
        float phi = acosf(2.0f * randomFloat(seed) - 1.0f);
        return Vec3(sinf(phi) * cosf(theta), cosf(phi), sinf(phi) * sinf(theta));
    }

    Vec3 randomHemisphere(const Vec3& normal, unsigned int& seed) const {
        Vec3 v = randomUnitVector(seed);
        return v.dot(normal) > 0.0f ? v : v * -1.0f;
    }

    float ggxDistribution(const Vec3& normal, const Vec3& halfVec, float roughness) const {
        float a = roughness * roughness;
        float a2 = a * a;
        float ndoth = fmaxf(normal.dot(halfVec), 0.0f);
        float denom = ndoth * ndoth * (a2 - 1.0f) + 1.0f;
        return a2 / (3.14159265f * denom * denom);
    }

    float geometrySchlickGGX(float ndotv, float roughness) const {
        float a = roughness + 1.0f;
        float k = a * a / 8.0f;
        return ndotv / (ndotv * (1.0f - k) + k);
    }

    float geometrySmith(const Vec3& normal, const Vec3& viewDir,
                        const Vec3& lightDir, float roughness) const {
        return geometrySchlickGGX(fmaxf(normal.dot(viewDir), 0.0f), roughness) *
               geometrySchlickGGX(fmaxf(normal.dot(lightDir), 0.0f), roughness);
    }

    Vec3 fresnelSchlick(float cosTheta, const Vec3& F0) const {
        return F0 + (Vec3(1.0f, 1.0f, 1.0f) - F0) * powf(1.0f - cosTheta, 5.0f);
    }

    Vec3 trace(const Ray& ray, unsigned int& seed, int depth = 0) const {
        if (depth >= maxBounces) return Vec3();

        HitInfo hit;
        if (!intersectScene(ray, hit)) {
            float t = 0.5f * (ray.direction.y + 1.0f);
            return Vec3(1.0f, 1.0f, 1.0f) * (1.0f - t) + Vec3(0.5f, 0.7f, 1.0f) * t;
        }

        const Material& mat = materials[hit.materialId];

        if (mat.emission.x > 0.0f || mat.emission.y > 0.0f || mat.emission.z > 0.0f) {
            return mat.emission;
        }

        float r = randomFloat(seed);
        Vec3 F0 = Vec3(0.04f, 0.04f, 0.04f);
        F0 = F0 * (1.0f - mat.metalness) + mat.albedo * mat.metalness;

        Vec3 viewDir = (ray.origin - hit.point).normalized();
        Vec3 halfVec = (viewDir + randomHemisphere(hit.normal, seed)).normalized();

        float ndotv = fmaxf(hit.normal.dot(viewDir), 0.0f);
        Vec3 Fr = fresnelSchlick(ndotv, F0);

        Vec3 diffuse;
        Vec3 specular;

        if (r < 0.5f || mat.metalness > 0.5f) {
            Vec3 reflectDir = ray.direction - hit.normal * (2.0f * ray.direction.dot(hit.normal));
            Ray reflectRay;
            reflectRay.origin = hit.point + hit.normal * 0.001f;
            reflectRay.direction = reflectDir.normalized();
            Vec3 reflectColor = trace(reflectRay, seed, depth + 1);

            float ndoth = fmaxf(hit.normal.dot(halfVec), 0.0f);
            float D = ggxDistribution(hit.normal, halfVec, mat.roughness);
            float G = geometrySmith(hit.normal, viewDir, reflectDir, mat.roughness);
            specular = Fr * D * G / (4.0f * ndotv + 0.0001f);

            Vec3 kd = Vec3(1.0f, 1.0f, 1.0f) - Fr;
            kd = kd * (1.0f - mat.metalness);
            diffuse = mat.albedo * kd * (1.0f / 3.14159265f);

            return (diffuse + specular) * reflectColor;
        } else {
            Vec3 lightDir = randomHemisphere(hit.normal, seed);
            Ray lightRay;
            lightRay.origin = hit.point + hit.normal * 0.001f;
            lightRay.direction = lightDir;
            Vec3 lightColor = trace(lightRay, seed, depth + 1);

            float ndotl = fmaxf(hit.normal.dot(lightDir), 0.0f);
            diffuse = mat.albedo * (1.0f / 3.14159265f) * ndotl;

            return diffuse * lightColor * 2.0f * 3.14159265f;
        }
    }

    void renderTile(unsigned int* pixelBuffer, int width, int height,
                    int tileX, int tileY, int tileW, int tileH) {
        Vec3 forward = (camera.target - camera.position).normalized();
        Vec3 right = forward.cross(camera.up).normalized();
        Vec3 up = right.cross(forward).normalized();
        float halfH = tanf(camera.fov * 0.5f * 3.14159265f / 180.0f);
        float halfW = halfH * camera.aspect;

        for (int y = tileY; y < tileY + tileH && y < height; y++) {
            for (int x = tileX; x < tileX + tileW && x < width; x++) {
                Vec3 accum(0, 0, 0);

                for (int s = 0; s < samplesPerPixel; s++) {
                    unsigned int seed = (unsigned int)(x + y * width) * 6364136223846793005ULL + s;

                    float u0 = randomFloat(seed);
                    float u1 = randomFloat(seed);
                    float px = (2.0f * (x + u0) / width - 1.0f) * halfW;
                    float py = (1.0f - 2.0f * (y + u1) / height) * halfH;

                    Vec3 dir = (forward + right * px + up * py).normalized();

                    Ray ray;
                    ray.origin = camera.position;
                    ray.direction = dir;

                    Vec3 color = trace(ray, seed);
                    accum = accum + color;
                }

                accum = accum * (1.0f / samplesPerPixel);
                accum.x = fminf(1.0f, accum.x);
                accum.y = fminf(1.0f, accum.y);
                accum.z = fminf(1.0f, accum.z);

                accum.x = powf(accum.x, 1.0f / 2.2f);
                accum.y = powf(accum.y, 1.0f / 2.2f);
                accum.z = powf(accum.z, 1.0f / 2.2f);

                unsigned int r = (unsigned int)(accum.x * 255.0f);
                unsigned int g = (unsigned int)(accum.y * 255.0f);
                unsigned int b = (unsigned int)(accum.z * 255.0f);
                pixelBuffer[y * width + x] = 0xFF000000 | (r << 16) | (g << 8) | b;
            }
        }
    }

    void renderFull(unsigned int* pixelBuffer, int width, int height) {
        int tileSize = 32;
        for (int ty = 0; ty < height; ty += tileSize) {
            for (int tx = 0; tx < width; tx += tileSize) {
                renderTile(pixelBuffer, width, height, tx, ty, tileSize, tileSize);
            }
        }
    }
};

extern "C" {
    PathTracer* pt_create() {
        PathTracer* pt = new PathTracer();
        pt->setupDefaultScene();
        return pt;
    }

    void pt_render(PathTracer* pt, unsigned int* buffer, int width, int height) {
        pt->renderFull(buffer, width, height);
    }

    void pt_set_samples(PathTracer* pt, int samples) {
        pt->samplesPerPixel = samples;
    }

    void pt_set_bounces(PathTracer* pt, int bounces) {
        pt->maxBounces = bounces;
    }

    void pt_destroy(PathTracer* pt) {
        delete pt;
    }
}
