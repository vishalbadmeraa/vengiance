#include <vector>
#include <cmath>
#include <algorithm>
#include <cstring>
#include <limits>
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

struct alignas(16) AABB {
    Vec3 min;
    Vec3 max;
    Vec3 center;
    float surfaceArea;
    int pad[4];

    AABB() {
        min = Vec3(1e30f, 1e30f, 1e30f);
        max = Vec3(-1e30f, -1e30f, -1e30f);
        surfaceArea = 0.0f;
    }

    void expand(const Vec3& p) {
        min.x = fminf(min.x, p.x);
        min.y = fminf(min.y, p.y);
        min.z = fminf(min.z, p.z);
        max.x = fmaxf(max.x, p.x);
        max.y = fmaxf(max.y, p.y);
        max.z = fmaxf(max.z, p.z);
        update();
    }

    void expand(const AABB& other) {
        min.x = fminf(min.x, other.min.x);
        min.y = fminf(min.y, other.min.y);
        min.z = fminf(min.z, other.min.z);
        max.x = fmaxf(max.x, other.max.x);
        max.y = fmaxf(max.y, other.max.y);
        max.z = fmaxf(max.z, other.max.z);
        update();
    }

    void update() {
        center.x = (min.x + max.x) * 0.5f;
        center.y = (min.y + max.y) * 0.5f;
        center.z = (min.z + max.z) * 0.5f;
        float dx = max.x - min.x;
        float dy = max.y - min.y;
        float dz = max.z - min.z;
        surfaceArea = 2.0f * (dx * dy + dy * dz + dz * dx);
    }

    float halfArea() const {
        float dx = max.x - min.x;
        float dy = max.y - min.y;
        float dz = max.z - min.z;
        return dx * dy + dy * dz + dz * dx;
    }
};

struct alignas(16) Ray {
    Vec3 origin;
    Vec3 direction;
    Vec3 invDir;
    float tMin;
    float tMax;

    Ray(const Vec3& o, const Vec3& d, float tmin = 0.0f, float tmax = 1e30f)
        : origin(o), direction(d), tMin(tmin), tMax(tmax) {
        invDir.x = 1.0f / d.x;
        invDir.y = 1.0f / d.y;
        invDir.z = 1.0f / d.z;
    }
};

struct Triangle {
    Vec3 v0, v1, v2;
    Vec3 normal;
    int materialId;

    Triangle(const Vec3& a, const Vec3& b, const Vec3& c, int mat = 0)
        : v0(a), v1(b), v2(c), materialId(mat) {
        Vec3 e1(b.x - a.x, b.y - a.y, b.z - a.z);
        Vec3 e2(c.x - a.x, c.y - a.y, c.z - a.z);
        normal.x = e1.y * e2.z - e1.z * e2.y;
        normal.y = e1.z * e2.x - e1.x * e2.z;
        normal.z = e1.x * e2.y - e1.y * e2.x;
        float len = sqrtf(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z);
        if (len > 1e-10f) {
            normal.x /= len; normal.y /= len; normal.z /= len;
        }
    }
};

struct BVHNode {
    AABB bounds;
    int leftChild;
    int rightChild;
    int firstPrim;
    int primCount;
    int isLeaf;
    int pad[2];
};

struct Bin {
    AABB bounds;
    int count;
};

class BVHBuilder {
    std::vector<BVHNode> nodes;
    std::vector<int> primIndices;
    int maxPrimsPerLeaf;
    int binCount;

public:
    BVHBuilder() : maxPrimsPerLeaf(4), binCount(12) {}

    int build(const std::vector<Triangle>& triangles) {
        nodes.clear();
        nodes.reserve(triangles.size() * 2);
        primIndices.resize(triangles.size());
        for (size_t i = 0; i < triangles.size(); i++) primIndices[i] = (int)i;

        if (triangles.empty()) return -1;

        AABB sceneBounds;
        for (auto& t : triangles) {
            sceneBounds.expand(t.v0);
            sceneBounds.expand(t.v1);
            sceneBounds.expand(t.v2);
        }

        int rootIdx = (int)nodes.size();
        nodes.push_back({});
        buildRecursive(triangles, 0, (int)triangles.size(), sceneBounds, rootIdx);
        return rootIdx;
    }

    float evaluateSAH(const std::vector<Triangle>& triangles,
                      int start, int end, int axis, float splitPos) {
        AABB leftBounds, rightBounds;
        int leftCount = 0, rightCount = 0;

        for (int i = start; i < end; i++) {
            int idx = primIndices[i];
            const Triangle& t = triangles[idx];
            Vec3 center(
                (t.v0.x + t.v1.x + t.v2.x) / 3.0f,
                (t.v0.y + t.v1.y + t.v2.y) / 3.0f,
                (t.v0.z + t.v1.z + t.v2.z) / 3.0f
            );
            float c = (&center.x)[axis];

            if (c <= splitPos) {
                leftBounds.expand(t.v0); leftBounds.expand(t.v1); leftBounds.expand(t.v2);
                leftCount++;
            } else {
                rightBounds.expand(t.v0); rightBounds.expand(t.v1); rightBounds.expand(t.v2);
                rightCount++;
            }
        }

        float cost = 1.0f;
        if (leftCount > 0) cost += leftCount * leftBounds.halfArea();
        if (rightCount > 0) cost += rightCount * rightBounds.halfArea();

        return cost;
    }

    void buildRecursive(const std::vector<Triangle>& triangles,
                        int start, int end, const AABB& nodeBounds, int nodeIdx) {
        BVHNode& node = nodes[nodeIdx];
        node.bounds = nodeBounds;
        node.firstPrim = start;
        node.primCount = end - start;
        node.leftChild = -1;
        node.rightChild = -1;

        if (node.primCount <= maxPrimsPerLeaf) {
            node.isLeaf = 1;
            return;
        }

        Vec3 extent(
            nodeBounds.max.x - nodeBounds.min.x,
            nodeBounds.max.y - nodeBounds.min.y,
            nodeBounds.max.z - nodeBounds.min.z
        );

        int bestAxis = 0;
        float bestCost = 1e30f;
        float bestSplit = 0.0f;

        for (int axis = 0; axis < 3; axis++) {
            if ((&extent.x)[axis] < 1e-8f) continue;

            float minC = (&nodeBounds.min.x)[axis];
            float maxC = (&nodeBounds.max.x)[axis];
            float binSize = (maxC - minC) / binCount;

            Bin bins[12];
            for (int i = 0; i < binCount; i++) {
                bins[i].count = 0;
                bins[i].bounds = AABB();
            }

            for (int i = start; i < end; i++) {
                int idx = primIndices[i];
                const Triangle& t = triangles[idx];
                Vec3 center(
                    (t.v0.x + t.v1.x + t.v2.x) / 3.0f,
                    (t.v0.y + t.v1.y + t.v2.y) / 3.0f,
                    (t.v0.z + t.v1.z + t.v2.z) / 3.0f
                );
                float c = (&center.x)[axis];
                int binIdx = (int)((c - minC) / (maxC - minC) * binCount);
                binIdx = binIdx < 0 ? 0 : (binIdx >= binCount ? binCount - 1 : binIdx);
                bins[binIdx].count++;
                bins[binIdx].bounds.expand(t.v0);
                bins[binIdx].bounds.expand(t.v1);
                bins[binIdx].bounds.expand(t.v2);
            }

            AABB leftScan[12], rightScan[12];
            int leftCount[12] = {0}, rightCount[12] = {0};

            AABB curLeft;
            int curLeftCount = 0;
            for (int i = 0; i < binCount - 1; i++) {
                curLeft.expand(bins[i].bounds);
                curLeftCount += bins[i].count;
                leftScan[i] = curLeft;
                leftCount[i] = curLeftCount;
            }

            AABB curRight;
            int curRightCount = 0;
            for (int i = binCount - 1; i > 0; i--) {
                curRight.expand(bins[i].bounds);
                curRightCount += bins[i].count;
                rightScan[i - 1] = curRight;
                rightCount[i - 1] = curRightCount;
            }

            for (int i = 0; i < binCount - 1; i++) {
                if (leftCount[i] == 0 || rightCount[i] == 0) continue;
                float cost = 1.0f +
                    leftCount[i] * leftScan[i].halfArea() +
                    rightCount[i] * rightScan[i].halfArea();
                float splitPos = minC + (i + 1) * binSize;
                if (cost < bestCost) {
                    bestCost = cost;
                    bestAxis = axis;
                    bestSplit = splitPos;
                }
            }
        }

        if (bestCost >= node.primCount || bestCost > 1e29f) {
            node.isLeaf = 1;
            return;
        }

        int leftStart = start;
        int rightStart = start;
        for (int i = start; i < end; i++) {
            int idx = primIndices[i];
            const Triangle& t = triangles[idx];
            Vec3 center(
                (t.v0.x + t.v1.x + t.v2.x) / 3.0f,
                (t.v0.y + t.v1.y + t.v2.y) / 3.0f,
                (t.v0.z + t.v1.z + t.v2.z) / 3.0f
            );
            float c = (&center.x)[bestAxis];
            if (c <= bestSplit) {
                std::swap(primIndices[i], primIndices[rightStart]);
                rightStart++;
            }
        }

        int leftCount = rightStart - leftStart;
        int rightCount = end - rightStart;

        if (leftCount == 0 || rightCount == 0) {
            node.isLeaf = 1;
            return;
        }

        AABB leftBounds, rightBounds;
        for (int i = start; i < rightStart; i++) {
            const Triangle& t = triangles[primIndices[i]];
            leftBounds.expand(t.v0); leftBounds.expand(t.v1); leftBounds.expand(t.v2);
        }
        for (int i = rightStart; i < end; i++) {
            const Triangle& t = triangles[primIndices[i]];
            rightBounds.expand(t.v0); rightBounds.expand(t.v1); rightBounds.expand(t.v2);
        }

        node.isLeaf = 0;
        node.leftChild = (int)nodes.size();
        node.rightChild = (int)nodes.size() + 1;

        nodes.push_back({});
        nodes.push_back({});
        buildRecursive(triangles, start, rightStart, leftBounds, node.leftChild);
        buildRecursive(triangles, rightStart, end, rightBounds, node.rightChild);
    }

    bool intersectRayAABB(const Ray& ray, const AABB& aabb) const {
        __m128 tMin = _mm_set1_ps(ray.tMin);
        __m128 tMax = _mm_set1_ps(ray.tMax);
        __m128 origin = _mm_set_ps(0, ray.origin.z, ray.origin.y, ray.origin.x);
        __m128 invDir = _mm_set_ps(0, ray.invDir.z, ray.invDir.y, ray.invDir.x);

        __m128 aabbMin = _mm_set_ps(0, aabb.min.z, aabb.min.y, aabb.min.x);
        __m128 aabbMax = _mm_set_ps(0, aabb.max.z, aabb.max.y, aabb.max.x);

        __m128 t0 = _mm_mul_ps(_mm_sub_ps(aabbMin, origin), invDir);
        __m128 t1 = _mm_mul_ps(_mm_sub_ps(aabbMax, origin), invDir);

        __m128 tNear = _mm_min_ps(t0, t1);
        __m128 tFar = _mm_max_ps(t0, t1);

        float nearMax = _mm_cvtss_f32(_mm_max_ss(
            _mm_max_ss(_mm_shuffle_ps(tNear, tNear, 0x55), _mm_shuffle_ps(tNear, tNear, 0xAA)),
            _mm_shuffle_ps(tNear, tNear, 0x00)
        ));
        float farMin = _mm_cvtss_f32(_mm_min_ss(
            _mm_min_ss(_mm_shuffle_ps(tFar, tFar, 0x55), _mm_shuffle_ps(tFar, tFar, 0xAA)),
            _mm_shuffle_ps(tFar, tFar, 0x00)
        ));

        return nearMax <= farMin && farMin >= 0.0f;
    }

    bool intersectRayTriangle(const Ray& ray, const Triangle& tri,
                               float& tOut, float& uOut, float& vOut) const {
        Vec3 e1(tri.v1.x - tri.v0.x, tri.v1.y - tri.v0.y, tri.v1.z - tri.v0.z);
        Vec3 e2(tri.v2.x - tri.v0.x, tri.v2.y - tri.v0.y, tri.v2.z - tri.v0.z);

        __m128 rayDir = _mm_set_ps(0, ray.direction.z, ray.direction.y, ray.direction.x);
        __m128 pvec = _mm_set_ps(0,
            ray.direction.x * e2.y - ray.direction.y * e2.x,
            ray.direction.z * e2.x - ray.direction.x * e2.z,
            ray.direction.y * e2.z - ray.direction.z * e2.y
        );

        float det = e1.x * pvec[0] + e1.y * pvec[1] + e1.z * pvec[2];
        if (fabsf(det) < 1e-10f) return false;

        float invDet = 1.0f / det;
        __m128 tvec = _mm_set_ps(0,
            ray.origin.z - tri.v0.z,
            ray.origin.y - tri.v0.y,
            ray.origin.x - tri.v0.x
        );

        float u = (tvec[0] * pvec[0] + tvec[1] * pvec[1] + tvec[2] * pvec[2]) * invDet;
        if (u < 0.0f || u > 1.0f) return false;

        __m128 qvec = _mm_set_ps(0,
            tvec[1] * e1.z - tvec[2] * e1.y,
            tvec[2] * e1.x - tvec[0] * e1.z,
            tvec[0] * e1.y - tvec[1] * e1.x
        );

        float v = (ray.direction.x * qvec[0] + ray.direction.y * qvec[1] + ray.direction.z * qvec[2]) * invDet;
        if (v < 0.0f || u + v > 1.0f) return false;

        float t = (e2.x * qvec[0] + e2.y * qvec[1] + e2.z * qvec[2]) * invDet;
        if (t < ray.tMin || t > ray.tMax) return false;

        tOut = t; uOut = u; vOut = v;
        return true;
    }

    bool traverse(const std::vector<Triangle>& triangles, const Ray& ray,
                  int& hitPrim, float& hitT) const {
        hitT = ray.tMax;
        hitPrim = -1;
        int stack[64];
        int sp = 0;
        stack[sp++] = 0;

        while (sp > 0) {
            int nodeIdx = stack[--sp];
            const BVHNode& node = nodes[nodeIdx];

            if (!intersectRayAABB(ray, node.bounds)) continue;

            if (node.isLeaf) {
                for (int i = 0; i < node.primCount; i++) {
                    int idx = primIndices[node.firstPrim + i];
                    float t, u, v;
                    if (intersectRayTriangle(ray, triangles[idx], t, u, v) && t < hitT) {
                        hitT = t;
                        hitPrim = idx;
                    }
                }
            } else {
                const BVHNode& left = nodes[node.leftChild];
                const BVHNode& right = nodes[node.rightChild];

                float leftT = intersectRayAABB(ray, left.bounds) ? hitT : 1e30f;
                float rightT = intersectRayAABB(ray, right.bounds) ? hitT : 1e30f;

                if (leftT <= rightT) {
                    stack[sp++] = node.rightChild;
                    stack[sp++] = node.leftChild;
                } else {
                    stack[sp++] = node.leftChild;
                    stack[sp++] = node.rightChild;
                }
            }
        }

        return hitPrim >= 0;
    }

    BVHNode* getNode(int idx) { return &nodes[idx]; }
    int getNodeCount() { return (int)nodes.size(); }
    int* getPrimIndices() { return primIndices.data(); }
};

extern "C" {
    BVHBuilder* bvh_create() {
        return new BVHBuilder();
    }

    int bvh_build(BVHBuilder* bvh, Triangle* tris, int count) {
        std::vector<Triangle> triangles(tris, tris + count);
        return bvh->build(triangles);
    }

    int bvh_traverse(BVHBuilder* bvh, Triangle* tris, int count,
                      float ox, float oy, float oz,
                      float dx, float dy, float dz,
                      float* hitT, int* hitPrim) {
        std::vector<Triangle> triangles(tris, tris + count);
        Ray ray(Vec3(ox, oy, oz), Vec3(dx, dy, dz));
        return bvh->traverse(triangles, ray, *hitPrim, *hitT) ? 1 : 0;
    }

    void bvh_destroy(BVHBuilder* bvh) {
        delete bvh;
    }
}
