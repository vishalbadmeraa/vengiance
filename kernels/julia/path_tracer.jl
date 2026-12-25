struct Ray
    origin::Vec3{Float64}
    direction::Vec3{Float64}
    t_min::Float64
    t_max::Float64
end

struct HitRecord
    t::Float64
    p::Vec3{Float64}
    normal::Vec3{Float64}
    material_id::Int
    u::Float64
    v::Float64
end

abstract type Material end

struct Lambertian <: Material
    albedo::Vec3{Float64}
end

struct Metal <: Material
    albedo::Vec3{Float64}
    roughness::Float64
end

struct Dielectric <: Material
    refractive_index::Float64
end

struct DiffuseLight <: Material
    emit::Vec3{Float64}
end

struct CookTorrance <: Material
    albedo::Vec3{Float64}
    roughness::Float64
    metallic::Float64
    ior::Float64
end

abstract type Shape end

struct Sphere <: Shape
    center::Vec3{Float64}
    radius::Float64
    material_id::Int
end

struct Triangle <: Shape
    v0::Vec3{Float64}
    v1::Vec3{Float64}
    v2::Vec3{Float64}
    material_id::Int
end

struct AABB
    min::Vec3{Float64}
    max::Vec3{Float64}
end

struct BVHNode
    bounds::AABB
    left::Int
    right::Int
    shape_idx::Int
    is_leaf::Bool
end

struct BVH
    nodes::Vector{BVHNode}
    shapes::Vector{Shape}
    materials::Vector{Material}
end

function intersect_aabb(ray::Ray, bounds::AABB)::Bool
    inv_dir = 1.0 ./ ray.direction
    t1 = (bounds.min .- ray.origin) .* inv_dir
    t2 = (bounds.max .- ray.origin) .* inv_dir
    tmin = max(ray.t_min, min(t1[1], t2[1]), min(t1[2], t2[2]), min(t1[3], t2[3]))
    tmax = min(ray.t_max, max(t1[1], t2[1]), max(t1[2], t2[2]), max(t1[3], t2[3]))
    return tmin <= tmax && tmax >= 0
end

function intersect_sphere(ray::Ray, sphere::Sphere)::Float64
    oc = ray.origin .- sphere.center
    a = dot(ray.direction, ray.direction)
    b = 2.0 * dot(oc, ray.direction)
    c = dot(oc, oc) - sphere.radius * sphere.radius
    disc = b * b - 4.0 * a * c
    if disc < 0
        return -1.0
    end
    t = (-b - sqrt(disc)) / (2.0 * a)
    if t < ray.t_min || t > ray.t_max
        t = (-b + sqrt(disc)) / (2.0 * a)
        if t < ray.t_min || t > ray.t_max
            return -1.0
        end
    end
    return t
end

function intersect_triangle(ray::Ray, tri::Triangle)::Float64
    edge1 = tri.v1 .- tri.v0
    edge2 = tri.v2 .- tri.v0
    h = cross(ray.direction, edge2)
    a = dot(edge1, h)
    if abs(a) < 1e-8
        return -1.0
    end
    f = 1.0 / a
    s = ray.origin .- tri.v0
    u = f * dot(s, h)
    if u < 0.0 || u > 1.0
        return -1.0
    end
    q = cross(s, edge1)
    v = f * dot(ray.direction, q)
    if v < 0.0 || u + v > 1.0
        return -1.0
    end
    t = f * dot(edge2, q)
    if t < ray.t_min || t > ray.t_max
        return -1.0
    end
    return t
end

function traverse_bvh!(ray::Ray, bvh::BVH, node_idx::Int, hit::Ref{HitRecord})
    node = bvh.nodes[node_idx]
    if !intersect_aabb(ray, node.bounds)
        return nothing
    end
    if node.is_leaf
        shape = bvh.shapes[node.shape_idx]
        t = -1.0
        if shape isa Sphere
            t = intersect_sphere(ray, shape)
        elseif shape isa Triangle
            t = intersect_triangle(ray, shape)
        end
        if t > 0
            p = ray.origin .+ t .* ray.direction
            normal = Vec3(0.0, 0.0, 0.0)
            if shape isa Sphere
                normal = (p .- shape.center) ./ shape.radius
            elseif shape isa Triangle
                normal = normalize(cross(shape.v1 .- shape.v0, shape.v2 .- shape.v0))
            end
            hit[] = HitRecord(t, p, normal, shape.material_id, 0.0, 0.0)
            ray.t_max = t
        end
        return nothing
    end
    traverse_bvh!(ray, bvh, node.left, hit)
    traverse_bvh!(ray, bvh, node.right, hit)
    return nothing
end

function cook_torrance_bsdf(wi::Vec3{Float64}, wo::Vec3{Float64}, n::Vec3{Float64}, mat::CookTorrance)::Vec3{Float64}
    h = normalize(wi .+ wo)
    ndotl = max(dot(n, wi), 1e-6)
    ndotv = max(dot(n, wo), 1e-6)
    ndoth = max(dot(n, h), 1e-6)
    hdotv = max(dot(h, wo), 1e-6)
    alpha = max(mat.roughness * mat.roughness, 0.001)
    alpha2 = alpha * alpha
    d = alpha2 / (π * ((ndoth * ndoth * (alpha2 - 1.0) + 1.0))^2)
    g = 2.0 * ndoth / (ndotv + ndoth)
    g *= 2.0 * ndoth / (ndotl + ndoth)
    f0 = ((1.0 - mat.ior) / (1.0 + mat.ior))^2
    f = f0 + (1.0 - f0) * (1.0 - hdotv)^5
    spec = d * g * f / (4.0 * ndotv * ndotl + 1e-6)
    kd = (1.0 - mat.metallic) * (1.0 - f) * (1.0 / π)
    return mat.albedo .* (kd .+ spec)
end

function scatter(ray::Ray, hit::HitRecord, material::Material, rng::MersenneTwister)::Tuple{Bool, Ray, Vec3{Float64}}
    if material isa Lambertian
        target = hit.p .+ hit.normal .+ random_unit_sphere(rng)
        scattered = Ray(hit.p, target .- hit.p, 0.001, Inf)
        attenuation = material.albedo
        return (true, scattered, attenuation)
    elseif material isa Metal
        reflected = reflect(ray.direction, hit.normal)
        fuzzed = reflected .+ material.roughness .* random_unit_sphere(rng)
        if dot(fuzzed, hit.normal) > 0
            scattered = Ray(hit.p, fuzzed, 0.001, Inf)
            attenuation = material.albedo
            return (true, scattered, attenuation)
        end
        return (false, Ray(Vec3(0,0,0), Vec3(0,0,0), 0, 0), Vec3(0,0,0))
    elseif material isa Dielectric
        et = dot(ray.direction, hit.normal) > 0 ? material.refractive_index : 1.0 / material.refractive_index
        cos_theta = min(dot(-ray.direction, hit.normal), 1.0)
        sin_theta = sqrt(1.0 - cos_theta * cos_theta)
        if et * sin_theta > 1.0
            reflected = reflect(ray.direction, hit.normal)
            scattered = Ray(hit.p, reflected, 0.001, Inf)
            return (true, scattered, Vec3(1.0, 1.0, 1.0))
        end
        r0 = ((1.0 - et) / (1.0 + et))^2
        reflect_prob = r0 + (1.0 - r0) * (1.0 - cos_theta)^5
        if rand(rng) < reflect_prob
            reflected = reflect(ray.direction, hit.normal)
            scattered = Ray(hit.p, reflected, 0.001, Inf)
            return (true, scattered, Vec3(1.0, 1.0, 1.0))
        end
        refracted = refract(ray.direction, hit.normal, et)
        scattered = Ray(hit.p, refracted, 0.001, Inf)
        return (true, scattered, Vec3(1.0, 1.0, 1.0))
    elseif material isa DiffuseLight
        return (false, Ray(Vec3(0,0,0), Vec3(0,0,0), 0, 0), material.emit)
    elseif material isa CookTorrance
        wi = normalize(hit.p .- ray.origin)
        wo = normalize(ray.origin .- hit.p)
        f = cook_torrance_bsdf(wi, wo, hit.normal, material)
        target = hit.p .+ hit.normal .+ random_unit_sphere(rng)
        scattered = Ray(hit.p, target .- hit.p, 0.001, Inf)
        return (true, scattered, f)
    end
    return (false, Ray(Vec3(0,0,0), Vec3(0,0,0), 0, 0), Vec3(0,0,0))
end

function mis_weight(pdf_a::Float64, pdf_b::Float64)::Float64
    pdf_a2 = pdf_a * pdf_a
    return pdf_a2 / (pdf_a2 + pdf_b * pdf_b)
end

function sample_area_light(light_center::Vec3{Float64}, light_normal::Vec3{Float64}, size::Float64, rng::MersenneTwister)::Tuple{Vec3{Float64}, Float64}
    u = rand(rng) - 0.5
    v = rand(rng) - 0.5
    tangent = normalize(cross(light_normal, abs(light_normal[1]) < 0.9 ? Vec3(1.0, 0.0, 0.0) : Vec3(0.0, 1.0, 0.0)))
    bitangent = cross(light_normal, tangent)
    point = light_center .+ u * size .* tangent .+ v * size .* bitangent
    pdf = 1.0 / (size * size * 4.0)
    return (point, pdf)
end

function trace_ray(ray::Ray, bvh::BVH, lights::Vector{Int}, depth::Int, rng::MersenneTwister)::Vec3{Float64}
    if depth <= 0
        return Vec3(0.0, 0.0, 0.0)
    end
    hit = Ref(HitRecord(0.0, Vec3(0,0,0), Vec3(0,0,0), 0, 0.0, 0.0))
    traverse_bvh!(ray, bvh, 1, hit)
    if hit[].t < 0
        sky_dir = normalize(ray.direction)
        t = 0.5 * (sky_dir[2] + 1.0)
        return (1.0 - t) * Vec3(0.5, 0.7, 1.0) + t * Vec3(0.8, 0.8, 0.8)
    end
    material = bvh.materials[hit[].material_id]
    if material isa DiffuseLight
        return material.emit
    end
    for light_idx in lights
        light_shape = bvh.shapes[light_idx]
    end
    scattered, attenuation = scatter(ray, hit[], material, rng)
    if !scattered[1]
        return Vec3(0.0, 0.0, 0.0)
    end
    emitted = material isa DiffuseLight ? material.emit : Vec3(0.0, 0.0, 0.0)
    indirect = attenuation .* trace_ray(scattered[2], bvh, lights, depth - 1, rng)
    return emitted .+ indirect
end

function progressive_render!(accumulator::Matrix{Vec3{Float64}}, bvh::BVH, camera::Camera, lights::Vector{Int}, num_samples::Int, spp::Int)
    height, width = size(accumulator)
    rng = MersenneTwister()
    for sample in 1:spp
        for y in 1:height
            for x in 1:width
                u = (x + rand(rng) - 0.5) / width
                v = (y + rand(rng) - 0.5) / height
                ray = generate_ray(camera, u, v, rng)
                color = trace_ray(ray, bvh, lights, 50, rng)
                n = num_samples + sample
                accumulator[y, x] = ((n - 1) * accumulator[y, x] .+ color) ./ n
            end
        end
    end
end

function generate_ray(camera::Camera, u::Float64, v::Float64, rng::MersenneTwister)::Ray
    aspect = camera.width / camera.height
    theta = camera.fov * π / 180.0
    half_height = tan(theta / 2.0)
    half_width = aspect * half_height
    lower_left = camera.origin .- half_width * camera.u .- half_height * camera.v .- camera.w
    horizontal = 2.0 * half_width * camera.u
    vertical = 2.0 * half_height * camera.v
    rd = camera.lens_radius * random_unit_disk(rng)
    offset = camera.u * rd[1] + camera.v * rd[2]
    direction = lower_left .+ u * horizontal .+ v * vertical .- camera.origin .- offset
    return Ray(camera.origin .+ offset, direction, 0.001, Inf)
end

struct Camera
    origin::Vec3{Float64}
    lower_left::Vec3{Float64}
    horizontal::Vec3{Float64}
    vertical::Vec3{Float64}
    u::Vec3{Float64}
    v::Vec3{Float64}
    w::Vec3{Float64}
    lens_radius::Float64
    fov::Float64
    width::Int
    height::Int
end

function random_unit_sphere(rng::MersenneTwister)::Vec3{Float64}
    while true
        p = 2.0 .* Vec3(rand(rng), rand(rng), rand(rng)) .- 1.0
        if dot(p, p) < 1.0
            return normalize(p)
        end
    end
end

function random_unit_disk(rng::MersenneTwister)::Vec3{Float64}
    while true
        p = Vec3(rand(rng), rand(rng), 0.0) * 2.0 .- 1.0
        if dot(p, p) < 1.0
            return p
        end
    end
end

function reflect(v::Vec3{Float64}, n::Vec3{Float64})::Vec3{Float64}
    return v .- 2.0 * dot(v, n) .* n
end

function refract(v::Vec3{Float64}, n::Vec3{Float64}, etai_over_etat::Float64)::Vec3{Float64}
    cos_theta = min(dot(-v, n), 1.0)
    r_out_perp = etai_over_etat .* (v .+ cos_theta .* n)
    r_out_parallel = -sqrt(abs(1.0 - dot(r_out_perp, r_out_perp))) .* n
    return r_out_perp .+ r_out_parallel
end
