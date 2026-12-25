struct MACGrid
    nx::Int
    ny::Int
    nz::Int
    u::Array{Float64, 3}
    v::Array{Float64, 3}
    w::Array{Float64, 3}
    p::Array{Float64, 3}
    div::Array{Float64, 3}
    temp::Array{Float64, 3}
    dx::Float64
    dy::Float64
    dz::Float64
end

function MACGrid(nx::Int, ny::Int, nz::Int, dx::Float64)::MACGrid
    MACGrid(
        nx, ny, nz,
        zeros(nx + 1, ny, nz),
        zeros(nx, ny + 1, nz),
        zeros(nx, ny, nz + 1),
        zeros(nx, ny, nz),
        zeros(nx, ny, nz),
        zeros(nx, ny, nz),
        dx, dx, dx
    )
end

function add_force!(grid::MACGrid, fx::Array{Float64}, fy::Array{Float64}, fz::Array{Float64}, dt::Float64)
    @inbounds @simd for k in 1:grid.nz
        for j in 1:grid.ny
            for i in 1:(grid.nx + 1)
                grid.u[i, j, k] += fx[i, j, k] * dt
            end
        end
    end
    @inbounds @simd for k in 1:grid.nz
        for j in 1:(grid.ny + 1)
            for i in 1:grid.nx
                grid.v[i, j, k] += fy[i, j, k] * dt
            end
        end
    end
    @inbounds @simd for k in 1:(grid.nz + 1)
        for j in 1:grid.ny
            for i in 1:grid.nx
                grid.w[i, j, k] += fz[i, j, k] * dt
            end
        end
    end
end

function compute_divergence!(grid::MACGrid)
    inv_dx = 1.0 / grid.dx
    @inbounds @simd for k in 1:grid.nz
        for j in 1:grid.ny
            for i in 1:grid.nx
                du = grid.u[i + 1, j, k] - grid.u[i, j, k]
                dv = grid.v[i, j + 1, k] - grid.v[i, j, k]
                dw = grid.w[i, j, k + 1] - grid.w[i, j, k]
                grid.div[i, j, k] = -(du + dv + dw) * inv_dx
            end
        end
    end
end

function pressure_solve_cg!(grid::MACGrid, tol::Float64, max_iter::Int)::Int
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx2 = grid.dx * grid.dx
    r = zeros(nx, ny, nz)
    p = zeros(nx, ny, nz)
    Ap = zeros(nx, ny, nz)
    compute_divergence!(grid)
    @inbounds @simd for k in 1:nz
        for j in 1:ny
            for i in 1:nx
                r[i, j, k] = grid.div[i, j, k]
                p[i, j, k] = r[i, j, k]
            end
        end
    end
    rho = dot(r, r)
    if sqrt(rho) < tol
        return 0
    end
    for iter in 1:max_iter
        @inbounds @simd for k in 1:nz
            for j in 1:ny
                for i in 1:nx
                    pn = i > 1 ? p[i - 1, j, k] : 0.0
                    ps = i < nx ? p[i + 1, j, k] : 0.0
                    pe = j > 1 ? p[i, j - 1, k] : 0.0
                    pw = j < ny ? p[i, j + 1, k] : 0.0
                    pf = k > 1 ? p[i, j, k - 1] : 0.0
                    pb = k < nz ? p[i, j, k + 1] : 0.0
                    Ap[i, j, k] = (6.0 * p[i, j, k] - pn - ps - pe - pw - pf - pb) / dx2
                end
            end
        end
        sigma = dot(p, Ap)
        if sigma < 1e-12
            break
        end
        alpha = rho / sigma
        @inbounds @simd for k in 1:nz
            for j in 1:ny
                for i in 1:nx
                    grid.p[i, j, k] += alpha * p[i, j, k]
                    r[i, j, k] -= alpha * Ap[i, j, k]
                end
            end
        end
        rho_new = dot(r, r)
        if sqrt(rho_new) < tol
            return iter
        end
        beta = rho_new / rho
        @inbounds @simd for k in 1:nz
            for j in 1:ny
                for i in 1:nx
                    p[i, j, k] = r[i, j, k] + beta * p[i, j, k]
                end
            end
        end
        rho = rho_new
    end
    return max_iter
end

function pressure_project!(grid::MACGrid)
    inv_dx = 1.0 / grid.dx
    @inbounds @simd for k in 1:grid.nz
        for j in 1:grid.ny
            for i in 2:grid.nx
                grid.u[i, j, k] -= (grid.p[i, j, k] - grid.p[i - 1, j, k]) * inv_dx
            end
        end
    end
    @inbounds @simd for k in 1:grid.nz
        for j in 2:grid.ny
            for i in 1:grid.nx
                grid.v[i, j, k] -= (grid.p[i, j, k] - grid.p[i, j - 1, k]) * inv_dx
            end
        end
    end
    @inbounds @simd for k in 2:grid.nz
        for j in 1:grid.ny
            for i in 1:grid.nx
                grid.w[i, j, k] -= (grid.p[i, j, k] - grid.p[i, j, k - 1]) * inv_dx
            end
        end
    end
end

function semi_lagrangian_advect!(grid::MACGrid, dt::Float64)
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx, dy, dz = grid.dx, grid.dy, grid.dz
    inv_dx = 1.0 / dx
    u_new = zeros(nx + 1, ny, nz)
    v_new = zeros(nx, ny + 1, nz)
    w_new = zeros(nx, ny, nz + 1)
    @inbounds for k in 1:nz
        for j in 1:ny
            for i in 1:(nx + 1)
                x = (i - 1) * dx
                y = (j - 0.5) * dy
                z = (k - 0.5) * dz
                u_val = grid.u[i, j, k]
                xb = x - dt * u_val
                yb = y - dt * interpolate_vy(grid, x, y, z)
                zb = z - dt * interpolate_wz(grid, x, y, z)
                u_new[i, j, k] = interpolate_u(grid, xb, yb, zb)
            end
        end
    end
    @inbounds for k in 1:nz
        for j in 1:(ny + 1)
            for i in 1:nx
                x = (i - 0.5) * dx
                y = (j - 1) * dy
                z = (k - 0.5) * dz
                v_val = grid.v[i, j, k]
                xb = x - dt * interpolate_ux(grid, x, y, z)
                yb = y - dt * v_val
                zb = z - dt * interpolate_wz(grid, x, y, z)
                v_new[i, j, k] = interpolate_v(grid, xb, yb, zb)
            end
        end
    end
    @inbounds for k in 1:(nz + 1)
        for j in 1:ny
            for i in 1:nx
                x = (i - 0.5) * dx
                y = (j - 0.5) * dy
                z = (k - 1) * dz
                w_val = grid.w[i, j, k]
                xb = x - dt * interpolate_ux(grid, x, y, z)
                yb = y - dt * interpolate_vy(grid, x, y, z)
                zb = z - dt * w_val
                w_new[i, j, k] = interpolate_w(grid, xb, yb, zb)
            end
        end
    end
    grid.u .= u_new
    grid.v .= v_new
    grid.w .= w_new
end

function interpolate_u(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx, dy, dz = grid.dx, grid.dy, grid.dz
    i = clamp(Int(floor(x / dx)) + 1, 1, nx)
    j = clamp(Int(floor(y / dy - 0.5)) + 1, 1, ny - 1)
    k = clamp(Int(floor(z / dz - 0.5)) + 1, 1, nz - 1)
    fx = (x - (i - 1) * dx) / dx
    fy = (y - (j - 0.5) * dy) / dy
    fz = (z - (k - 0.5) * dz) / dz
    i = clamp(i, 1, nx)
    j = clamp(j, 1, ny)
    k = clamp(k, 1, nz)
    v00 = grid.u[i, j, k] + (grid.u[i + 1, j, k] - grid.u[i, j, k]) * fx
    v10 = grid.u[i, j + 1, k] + (grid.u[i + 1, j + 1, k] - grid.u[i, j + 1, k]) * fx
    v01 = grid.u[i, j, k + 1] + (grid.u[i + 1, j, k + 1] - grid.u[i, j, k + 1]) * fx
    v11 = grid.u[i, j + 1, k + 1] + (grid.u[i + 1, j + 1, k + 1] - grid.u[i, j + 1, k + 1]) * fx
    v0 = v00 + (v10 - v00) * fy
    v1 = v01 + (v11 - v01) * fy
    return v0 + (v1 - v0) * fz
end

function interpolate_v(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx, dy, dz = grid.dx, grid.dy, grid.dz
    i = clamp(Int(floor(x / dx - 0.5)) + 1, 1, nx - 1)
    j = clamp(Int(floor(y / dy)) + 1, 1, ny)
    k = clamp(Int(floor(z / dz - 0.5)) + 1, 1, nz - 1)
    fx = (x - (i - 0.5) * dx) / dx
    fy = (y - (j - 1) * dy) / dy
    fz = (z - (k - 0.5) * dz) / dz
    i = clamp(i, 1, nx)
    j = clamp(j, 1, ny)
    k = clamp(k, 1, nz)
    v00 = grid.v[i, j, k] + (grid.v[i + 1, j, k] - grid.v[i, j, k]) * fx
    v10 = grid.v[i, j + 1, k] + (grid.v[i + 1, j + 1, k] - grid.v[i, j + 1, k]) * fx
    v01 = grid.v[i, j, k + 1] + (grid.v[i + 1, j, k + 1] - grid.v[i, j, k + 1]) * fx
    v11 = grid.v[i, j + 1, k + 1] + (grid.v[i + 1, j + 1, k + 1] - grid.v[i, j + 1, k + 1]) * fx
    v0 = v00 + (v10 - v00) * fy
    v1 = v01 + (v11 - v01) * fy
    return v0 + (v1 - v0) * fz
end

function interpolate_w(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx, dy, dz = grid.dx, grid.dy, grid.dz
    i = clamp(Int(floor(x / dx - 0.5)) + 1, 1, nx - 1)
    j = clamp(Int(floor(y / dy - 0.5)) + 1, 1, ny - 1)
    k = clamp(Int(floor(z / dz)) + 1, 1, nz)
    fx = (x - (i - 0.5) * dx) / dx
    fy = (y - (j - 0.5) * dy) / dy
    fz = (z - (k - 1) * dz) / dz
    i = clamp(i, 1, nx)
    j = clamp(j, 1, ny)
    k = clamp(k, 1, nz)
    v00 = grid.w[i, j, k] + (grid.w[i + 1, j, k] - grid.w[i, j, k]) * fx
    v10 = grid.w[i, j + 1, k] + (grid.w[i + 1, j + 1, k] - grid.w[i, j + 1, k]) * fx
    v01 = grid.w[i, j, k + 1] + (grid.w[i + 1, j, k + 1] - grid.w[i, j, k + 1]) * fx
    v11 = grid.w[i, j + 1, k + 1] + (grid.w[i + 1, j + 1, k + 1] - grid.w[i, j + 1, k + 1]) * fx
    v0 = v00 + (v10 - v00) * fy
    v1 = v01 + (v11 - v01) * fy
    return v0 + (v1 - v0) * fz
end

function interpolate_ux(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    return interpolate_u(grid, x, y, z)
end

function interpolate_vy(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    return interpolate_v(grid, x, y, z)
end

function interpolate_wz(grid::MACGrid, x::Float64, y::Float64, z::Float64)::Float64
    return interpolate_w(grid, x, y, z)
end

function add_vorticity_confinement!(grid::MACGrid, dt::Float64, strength::Float64)
    nx, ny, nz = grid.nx, grid.ny, grid.nz
    dx = grid.dx
    vort = zeros(3, nx, ny, nz)
    @inbounds for k in 2:(nz - 1)
        for j in 2:(ny - 1)
            for i in 2:(nx - 1)
                dwdy = (grid.w[i, j + 1, k] - grid.w[i, j - 1, k]) / (2 * dx)
                dvdz = (grid.v[i, j, k + 1] - grid.v[i, j, k - 1]) / (2 * dx)
                vort[1, i, j, k] = dwdy - dvdz
                dudz = (grid.u[i, j, k + 1] - grid.u[i, j, k - 1]) / (2 * dx)
                dwdx = (grid.w[i + 1, j, k] - grid.w[i - 1, j, k]) / (2 * dx)
                vort[2, i, j, k] = dudz - dwdx
                dvdx = (grid.v[i + 1, j, k] - grid.v[i - 1, j, k]) / (2 * dx)
                dudy = (grid.u[i, j + 1, k] - grid.u[i, j - 1, k]) / (2 * dx)
                vort[3, i, j, k] = dvdx - dudy
            end
        end
    end
    @inbounds for k in 2:(nz - 1)
        for j in 2:(ny - 1)
            for i in 2:(nx - 1)
                eta_mag = sqrt(vort[1, i, j, k]^2 + vort[2, i, j, k]^2 + vort[3, i, j, k]^2) + 1e-8
                n = zeros(3)
                for d in 1:3
                    n[d] = (eta_mag > 1e-8) ? vort[d, i, j, k] / eta_mag : 0.0
                end
                dwdy = (eta_mag > 1e-8) ? (abs(vort[1, i, j + 1, k]) - abs(vort[1, i, j - 1, k])) / (2 * dx) : 0.0
                dvdz = (eta_mag > 1e-8) ? (abs(vort[1, i, j, k + 1]) - abs(vort[1, i, j, k - 1])) / (2 * dx) : 0.0
                dudz = (eta_mag > 1e-8) ? (abs(vort[2, i, j, k + 1]) - abs(vort[2, i, j, k - 1])) / (2 * dx) : 0.0
                dwdx = (eta_mag > 1e-8) ? (abs(vort[2, i + 1, j, k]) - abs(vort[2, i - 1, j, k])) / (2 * dx) : 0.0
                dvdx = (eta_mag > 1e-8) ? (abs(vort[3, i + 1, j, k]) - abs(vort[3, i - 1, j, k])) / (2 * dx) : 0.0
                dudy = (eta_mag > 1e-8) ? (abs(vort[3, i, j + 1, k]) - abs(vort[3, i, j - 1, k])) / (2 * dx) : 0.0
                grad_eta = zeros(3)
                grad_eta[1] = dwdy - dvdz
                grad_eta[2] = dudz - dwdx
                grad_eta[3] = dvdx - dudy
                g_mag = sqrt(grad_eta[1]^2 + grad_eta[2]^2 + grad_eta[3]^2) + 1e-8
                f_conf = zeros(3)
                for d in 1:3
                    f_conf[d] = strength * dt * cross(n, grad_eta ./ g_mag)[d]
                end
                grid.u[i, j, k] += f_conf[1]
                grid.v[i, j, k] += f_conf[2]
                grid.w[i, j, k] += f_conf[3]
            end
        end
    end
end

function timestep!(grid::MACGrid, dt::Float64, gravity::Float64, vorticity_strength::Float64, cg_tol::Float64, cg_max_iter::Int)
    fx = zeros(grid.nx + 1, grid.ny, grid.nz)
    fy = zeros(grid.nx, grid.ny + 1, grid.nz)
    fz = zeros(grid.nx, grid.ny, grid.nz + 1)
    @inbounds @simd for j in 1:grid.ny
        for i in 1:grid.nx
            fy[i, j, 1:grid.ny] .= -gravity
        end
    end
    add_force!(grid, fx, fy, fz, dt)
    semi_lagrangian_advect!(grid, dt)
    pressure_solve_cg!(grid, cg_tol, cg_max_iter)
    pressure_project!(grid)
    add_vorticity_confinement!(grid, dt, vorticity_strength)
end
