// 2D 仿射矩阵和三维朝向的小工具，取自 Lookama 的 engine/math.ts。

export const pt = (x = 0, y = 0) => ({ x, y })
export const rad = Math.PI / 180
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (a, b, t) => a + (b - a) * t
export const between = (a, b, t) => pt(mix(a.x, b.x, t), mix(a.y, b.y, t))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// 矩阵 { x, y, a, b, c, d }：先线性变换 (a b; c d)，再平移 (x, y)。
export function matrix(x = 0, y = 0, a = 1, b = 0, c = 0, d = a) {
  return { x, y, a, b, c, d }
}

export function apply(m, x, y) {
  return pt(m.x + m.a * x + m.c * y, m.y + m.b * x + m.d * y)
}

export function compose(m, n) {
  const o = apply(m, n.x, n.y)
  return matrix(
    o.x,
    o.y,
    m.a * n.a + m.c * n.b,
    m.b * n.a + m.d * n.b,
    m.a * n.c + m.c * n.d,
    m.b * n.c + m.d * n.d
  )
}

export function transformed(path, m) {
  const result = new Path2D()
  result.addPath(path, { a: m.a, b: m.b, c: m.c, d: m.d, e: m.x, f: m.y })
  return result
}

// 头部朝向：yaw 左右转，pitch 抬低头，roll 歪头，单位为度。
// 返回右、下、前三个轴，以及把头部坐标转到屏幕坐标的 turn()。
export function basis(yaw, pitch, roll) {
  function spin(u, v, angle) {
    const c = Math.cos(angle * rad),
      s = Math.sin(angle * rad)
    return [u.map((n, i) => n * c + v[i] * s), v.map((n, i) => n * c - u[i] * s)]
  }
  let [f, r] = spin([0, 0, 1], [1, 0, 0], yaw)
  let d = [0, 1, 0]
  ;[d, f] = spin(d, f, pitch)
  ;[r, d] = spin(r, d, roll)
  const turn = (x, y, z) => [0, 1, 2].map((i) => r[i] * x + d[i] * y + f[i] * z)
  return { f, r, d, turn }
}
