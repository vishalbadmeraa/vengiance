struct MortonCode
    code::UInt64
    index::Int
end

const FLOAT_TO_UINT(x) = reinterpret(UInt32, Float32(x))

function expand_bits(v::UInt32)::UInt64
    v = UInt64(v) & 0x3FFFFFF
    v = (v | (v << 16)) & 0x30000FFFF
    v = (v | (v << 8)) & 0x300F00F00F
    v = (v | (v << 4)) & 0x30C30C30C30C3
    v = (v | (v << 2)) & 0x9249249249249
    return v
end

function morton_code_3d(p::Vec3{Float64}, bounds_min::Vec3{Float64}, bounds_max::Vec3{Float64})::UInt64
    scale = 1023.0 ./ (bounds_max .- bounds_min)
    x = UInt32(clamp((p[1] - bounds_min[1]) * scale[1], 0.0, 1023.0))
    y = UInt32(clamp((p[2] - bounds_min[2]) * scale[2], 0.0, 1023.0))
    z = UInt32(clamp((p[3] - bounds_min[3]) * scale[3], 0.0, 1023.0))
    return expand_bits(x) | (expand_bits(y) << 1) | (expand_bits(z) << 2)
end

function compute_centroids(shapes::Vector{Shape})::Tuple{Vector{Vec3{Float64}}, Vec3{Float64}, Vec3{Float64}}
    n = length(shapes)
    centroids = Vector{Vec3{Float64}}(undef, n)
    for (i, shape) in enumerate(shapes)
        if shape isa Sphere
            centroids[i] = shape.center
        elseif shape isa Triangle
            centroids[i] = (shape.v0 .+ shape.v1 .+ shape.v2) / 3.0
        end
    end
    bounds_min = Vec3(Inf, Inf, Inf)
    bounds_max = Vec3(-Inf, -Inf, -Inf)
    for c in centroids
        bounds_min = min.(bounds_min, c)
        bounds_max = max.(bounds_max, c)
    end
    return centroids, bounds_min, bounds_max
end

function build_morton_codes(centroids::Vector{Vec3{Float64}}, bounds_min::Vec3{Float64}, bounds_max::Vec3{Float64})::Vector{MortonCode}
    n = length(centroids)
    codes = Vector{MortonCode}(undef, n)
    for (i, c) in enumerate(centroids)
        code = morton_code_3d(c, bounds_min, bounds_max)
        codes[i] = MortonCode(code, i)
    end
    sort!(codes, by = x -> x.code)
    return codes
end

function clz(x::UInt64)::Int
    if x == 0
        return 64
    end
    return 64 - Int(floor(log2(x))) - 1
end

function delta(nodes::Vector{MortonCode}, i::Int, j::Int)::Int
    if i < 1 || j > length(nodes) || i == j
        return 64
    end
    return clz(nodes[i].code ⊻ nodes[j].code)
end

function build_radix_tree(codes::Vector{MortonCode})::Tuple{Vector{Int}, Vector{Int}, Vector{Int}}
    n = length(codes)
    parents = zeros(Int, n)
    lefts = zeros(Int, n)
    rights = zeros(Int, n)
    firsts = zeros(Int, n)
    lasts = zeros(Int, n)
    firsts[1] = 1
    lasts[1] = n
    for i in 1:(n - 1)
        d = delta(codes, i, i + 1)
        first = i
        last = i + 1
        j = i
        while j > 1 && delta(codes, j - 1, i) >= d
            j = parents[j]
        end
        if j == 1 || delta(codes, j - 1, i) < delta(codes, j - 1, j)
            node = n + i
            lefts[node] = j
            rights[node] = i + 1
            if i + 1 < n
                parents[i + 1] = node
            end
            if j > 1
                parents[node] = parents[j]
                if parents[j] > 0
                    if lefts[parents[j]] == j
                        lefts[parents[j]] = node
                    else
                        rights[parents[j]] = node
                    end
                end
            end
        end
    end
    return (parents, lefts, rights)
end

struct SAHBucket
    count::Int
    bounds::AABB
end

function SAHBucket()
    SAHBucket(0, AABB(Vec3(Inf, Inf, Inf), Vec3(-Inf, -Inf, -Inf)))
end

function compute_bounds(shapes::Vector{Shape}, indices::Vector{Int})::AABB
    bmin = Vec3(Inf, Inf, Inf)
    bmax = Vec3(-Inf, -Inf, -Inf)
    for idx in indices
        shape = shapes[idx]
        if shape isa Sphere
            c = shape.center
            r = shape.radius
            bmin = min.(bmin, c .- r)
            bmax = max.(bmax, c .+ r)
        elseif shape isa Triangle
            for v in [shape.v0, shape.v1, shape.v2]
                bmin = min.(bmin, v)
                bmax = max.(bmax, v)
            end
        end
    end
    return AABB(bmin, bmax)
end

const TRAVERSAL_COST = 1.0
const INTERSECTION_COST = 2.0

function sah_split(shapes::Vector{Shape}, indices::Vector{Int}, bounds::AABB)::Tuple{Int, Vector{Int}, Vector{Int}}
    n = length(indices)
    if n <= 2
        return (n ÷ 2, indices[1:(n ÷ 2)], indices[(n ÷ 2 + 1):end])
    end
    extent = bounds.max .- bounds.min
    axis = argmax(extent)
    sort!(indices, by = i -> begin
        shape = shapes[i]
        if shape isa Sphere
            shape.center[axis]
        elseif shape isa Triangle
            (shape.v0[axis] + shape.v1[axis] + shape.v2[axis]) / 3.0
        else
            0.0
        end
    end)
    num_buckets = 12
    buckets = [SAHBucket() for _ in 1:num_buckets]
    for idx in indices
        shape = shapes[idx]
        centroid = if shape isa Sphere
            shape.center[axis]
        elseif shape isa Triangle
            (shape.v0[axis] + shape.v1[axis] + shape.v2[axis]) / 3.0
        end
        b = Int(floor((centroid - bounds.min[axis]) / (extent[axis] + 1e-8) * num_buckets))
        b = clamp(b, 1, num_buckets)
        buckets[b].count += 1
        if shape isa Sphere
            c = shape.center
            r = shape.radius
            buckets[b].bounds = AABB(min.(buckets[b].bounds.min, c .- r), max.(buckets[b].bounds.max, c .+ r))
        elseif shape isa Triangle
            for v in [shape.v0, shape.v1, shape.v2]
                buckets[b].bounds = AABB(min.(buckets[b].bounds.min, v), max.(buckets[b].bounds.max, v))
            end
        end
    end
    best_cost = Inf
    best_split = 1
    prefix_counts = zeros(Int, num_buckets)
    prefix_bounds = [AABB(Vec3(Inf, Inf, Inf), Vec3(-Inf, -Inf, -Inf)) for _ in 1:num_buckets]
    count_so_far = 0
    for b in 1:num_buckets
        count_so_far += buckets[b].count
        prefix_counts[b] = count_so_far
        if b > 1
            prefix_bounds[b] = AABB(
                min.(prefix_bounds[b - 1].min, buckets[b].bounds.min),
                max.(prefix_bounds[b - 1].max, buckets[b].bounds.max)
            )
        else
            prefix_bounds[b] = buckets[b].bounds
        end
    end
    for split in 1:(num_buckets - 1)
        left_count = prefix_counts[split]
        right_count = n - left_count
        if left_count == 0 || right_count == 0
            continue
        end
        left_bounds = prefix_bounds[split]
        right_bounds = AABB(Vec3(Inf, Inf, Inf), Vec3(-Inf, -Inf, -Inf))
        for b in (split + 1):num_buckets
            right_bounds = AABB(
                min.(right_bounds.min, buckets[b].bounds.min),
                max.(right_bounds.max, buckets[b].bounds.max)
            )
        end
        left_sa = surface_area(left_bounds)
        right_sa = surface_area(right_bounds)
        parent_sa = surface_area(bounds)
        cost = TRAVERSAL_COST + (left_sa * left_count + right_sa * right_count) / parent_sa * INTERSECTION_COST
        if cost < best_cost
            best_cost = cost
            best_split = split
        end
    end
    split_idx = prefix_counts[best_split]
    return (split_idx, indices[1:split_idx], indices[(split_idx + 1):end])
end

function surface_area(bounds::AABB)::Float64
    d = bounds.max .- bounds.min
    if d[1] < 0 || d[2] < 0 || d[3] < 0
        return 0.0
    end
    return 2.0 * (d[1] * d[2] + d[1] * d[3] + d[2] * d[3])
end

function build_bvh(shapes::Vector{Shape})::BVH
    n = length(shapes)
    nodes = BVHNode[]
    all_indices = collect(1:n)
    build_bvh_recursive!(nodes, shapes, all_indices, compute_bounds(shapes, all_indices))
    return BVH(nodes, shapes, Vector{Material}())
end

function build_bvh_recursive!(nodes::Vector{BVHNode}, shapes::Vector{Shape}, indices::Vector{Int}, bounds::AABB)::Int
    node_idx = length(nodes) + 1
    push!(nodes, BVHNode(bounds, 0, 0, 0, false))
    if length(indices) == 1
        nodes[node_idx] = BVHNode(bounds, 0, 0, indices[1], true)
    else
        split_idx, left_idx, right_idx = sah_split(shapes, indices, bounds)
        if length(left_idx) == 0 || length(right_idx) == 0
            split_idx = length(indices) ÷ 2
            left_idx = indices[1:split_idx]
            right_idx = indices[(split_idx + 1):end]
        end
        left_node = build_bvh_recursive!(nodes, shapes, left_idx, compute_bounds(shapes, left_idx))
        right_node = build_bvh_recursive!(nodes, shapes, right_idx, compute_bounds(shapes, right_idx))
        nodes[node_idx] = BVHNode(bounds, left_node, right_node, 0, false)
    end
    return node_idx
end

function ray_aabb_intersect_simd(ray::Ray, bounds::AABB)::Bool
    inv_dir = 1.0 ./ ray.direction
    t1 = (bounds.min .- ray.origin) .* inv_dir
    t2 = (bounds.max .- ray.origin) .* inv_dir
    tmin_vec = min.(t1, t2)
    tmax_vec = max.(t1, t2)
    tmin = max(ray.t_min, tmin_vec[1], tmin_vec[2], tmin_vec[3])
    tmax = min(ray.t_max, tmax_vec[1], tmax_vec[2], tmax_vec[3])
    return tmin <= tmax
end
