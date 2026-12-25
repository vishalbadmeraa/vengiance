using Sockets
using JSON

struct JuliaJob
    kernel::String
    params::Dict{String, Any}
    id::String
end

mutable struct JobResult
    success::Bool
    data::Dict{String, Any}
    error::Union{String, Nothing}
    duration_ms::Float64
end

const KERNEL_REGISTRY = Dict{String, Function}()

function register_kernel(name::String, f::Function)
    KERNEL_REGISTRY[name] = f
end

function load_kernels()
    include("path_tracer.jl")
    include("fluid_solver.jl")
    include("bvh_builder.jl")
end

function execute_kernel(job::JuliaJob)::JobResult
    if !haskey(KERNEL_REGISTRY, job.kernel)
        return JobResult(false, Dict{String, Any}(), "Unknown kernel: $(job.kernel)", 0.0)
    end
    start_time = time()
    try
        result = KERNEL_REGISTRY[job.kernel](job.params)
        elapsed = (time() - start_time) * 1000.0
        return JobResult(true, Dict{String, Any}("result" => result, "kernel" => job.kernel), nothing, elapsed)
    catch e
        elapsed = (time() - start_time) * 1000.0
        return JobResult(false, Dict{String, Any}(), string(e), elapsed)
    end
end

function handle_request(client::TCPSocket)
    try
        request = readline(client)
        if isempty(request)
            close(client)
            return
        end
        parts = split(request)
        if length(parts) < 2
            write(client, "HTTP/1.1 400 Bad Request\r\nContent-Length: 22\r\n\r\n{\"error\":\"bad request\"}")
            close(client)
            return
        end
        method = parts[1]
        path = parts[2]
        headers = Dict{String, String}()
        content_length = 0
        while true
            line = readline(client)
            if isempty(line)
                break
            end
            if startswith(lowercase(line), "content-length:")
                content_length = parse(Int, split(line, ":")[2])
            end
        end
        body = ""
        if content_length > 0
            body = String(read(client, content_length))
        end
        if method == "POST" && path == "/execute"
            job_data = JSON.parse(body)
            job = JuliaJob(
                get(job_data, "kernel", ""),
                get(job_data, "params", Dict{String, Any}()),
                get(job_data, "id", string(time_ns()))
            )
            result = execute_kernel(job)
            response_body = JSON.json(Dict{String, Any}(
                "id" => job.id,
                "success" => result.success,
                "data" => result.data,
                "error" => result.error,
                "duration_ms" => result.duration_ms
            ))
            write(client, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: $(length(response_body))\r\n\r\n$(response_body)")
        elseif method == "GET" && path == "/kernels"
            kernel_list = collect(keys(KERNEL_REGISTRY))
            response_body = JSON.json(Dict{String, Any}("kernels" => kernel_list))
            write(client, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: $(length(response_body))\r\n\r\n$(response_body)")
        elseif method == "GET" && path == "/health"
            response_body = JSON.json(Dict{String, Any}("status" => "ok", "pid" => getpid()))
            write(client, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: $(length(response_body))\r\n\r\n$(response_body)")
        else
            write(client, "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
        end
    catch e
        try
            error_body = JSON.json(Dict{String, Any}("error" => string(e)))
            write(client, "HTTP/1.1 500 Internal Server Error\r\nContent-Type: application/json\r\nContent-Length: $(length(error_body))\r\n\r\n$(error_body)")
        catch
        end
    finally
        close(client)
    end
end

function path_tracer_kernel(params::Dict{String, Any})::Dict{String, Any}
    width = get(params, "width", 800)
    height = get(params, "height", 600)
    samples = get(params, "samples", 4)
    materials = [
        Lambertian(Vec3(0.8, 0.2, 0.2)),
        Metal(Vec3(0.8, 0.6, 0.2), 0.3),
        Dielectric(1.5),
        DiffuseLight(Vec3(10.0, 10.0, 10.0)),
        CookTorrance(Vec3(0.9, 0.8, 0.7), 0.2, 0.5, 1.5)
    ]
    shapes = Vector{Shape}([
        Sphere(Vec3(0.0, 0.0, -1.0), 0.5, 1),
        Sphere(Vec3(0.0, -100.5, -1.0), 100.0, 2),
        Sphere(Vec3(1.0, 0.0, -1.0), 0.5, 3),
        Sphere(Vec3(-1.0, 0.0, -1.0), 0.5, 4),
        Triangle(Vec3(-0.5, -0.5, 0.0), Vec3(0.5, -0.5, 0.0), Vec3(0.0, 0.5, 0.0), 5)
    ])
    bvh = build_bvh(shapes)
    bvh = BVH(bvh.nodes, bvh.shapes, materials)
    accumulator = zeros(Vec3{Float64}, height, width)
    camera = Camera(
        Vec3(0.0, 0.0, 3.0),
        Vec3(-1.0, -0.5, -1.0),
        Vec3(2.0, 0.0, 0.0),
        Vec3(0.0, 1.0, 0.0),
        Vec3(1.0, 0.0, 0.0),
        Vec3(0.0, 1.0, 0.0),
        Vec3(0.0, 0.0, 1.0),
        0.0, 90.0, width, height
    )
    lights = Int[4]
    progressive_render!(accumulator, bvh, camera, lights, 0, samples)
    return Dict{String, Any}(
        "width" => width, "height" => height,
        "samples" => samples,
        "pixels" => "accumulated_$(width)x$(height)"
    )
end

function fluid_solver_kernel(params::Dict{String, Any})::Dict{String, Any}
    nx = get(params, "nx", 64)
    ny = get(params, "ny", 64)
    nz = get(params, "nz", 64)
    steps = get(params, "steps", 100)
    dt = get(params, "dt", 0.01)
    gravity = get(params, "gravity", 9.81)
    vorticity = get(params, "vorticity", 0.5)
    grid = MACGrid(nx, ny, nz, 0.01)
    @inbounds for k in 1:nz
        for j in 1:ny
            for i in 1:nx
                x = (i - 0.5) * 0.01
                y = (j - 0.5) * 0.01
                z = (k - 0.5) * 0.01
                center = (x - 0.32)^2 + (y - 0.1)^2 + (z - 0.32)^2
                if center < 0.05^2
                    grid.u[i, j, k] = rand() * 2.0 - 1.0
                    grid.v[i, j, k] = rand() * 2.0 - 1.0
                    grid.w[i, j, k] = rand() * 2.0 - 1.0
                end
            end
        end
    end
    for s in 1:steps
        timestep!(grid, dt, gravity, vorticity, 1e-6, 100)
    end
    return Dict{String, Any}(
        "nx" => nx, "ny" => ny, "nz" => nz,
        "steps" => steps, "grid_state" => "simulated_$(nx)x$(ny)x$(nz)"
    )
end

function main()
    load_kernels()
    register_kernel("path_tracer", path_tracer_kernel)
    register_kernel("fluid_solver", fluid_solver_kernel)
    port = parse(Int, get(ENV, "JULIA_PORT", "8500"))
    server = listen(port)
    println("Julia kernel server listening on 0.0.0.0:$(port)")
    println("Available kernels: $(collect(keys(KERNEL_REGISTRY)))")
    while true
        client = accept(server)
        @async handle_request(client)
    end
end

if !isassigned(Base.TLS, length(Base.TLS))
    main()
end
