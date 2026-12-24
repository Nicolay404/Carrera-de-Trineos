"""Crea los modelos de entorno de Carreras de Trineos y exporta entorno.glb.

Uso en Blender: exec(compile(open(ruta).read(), ruta, 'exec'))
Cada función de modelo dibuja en metros, con Z arriba y el frente hacia -Y
(en el juego, +Z). El color va en los vértices: no hace falta textura.
Materiales: M_Color (mate), M_Brillo (hielo), M_Luz (brilla de noche).
"""
import bpy, math, random
from mathutils import Vector as V, Matrix, Euler

SNOW, SNOW2, WOOD, WOOD2, PLANK = 0xF4F9FE, 0xD3E5F4, 0x85532E, 0x5C3820, 0xA8713F
CREAM, STONE, STONE2, SLATE = 0xEADCC0, 0x858D99, 0x656D79, 0x4A525E
RED, GREEN, GREEN2, GOLD, DARK = 0xCB2F2A, 0x2F7D43, 0x1F5C33, 0xE2B13C, 0x2A2D33
ICE, ICE2, ICE3, GLOW = 0xB9E8F6, 0x7CCBE8, 0x4BA6D2, 0xFFCB66
BULBS = (0xFF5A4A, 0xFFD25A, 0x5BE07A, 0x6CB8FF)
MATS = ('M_Color_En', 'M_Brillo_En', 'M_Luz_En')
C, B, L = 0, 1, 2


def lin(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return [f(((h >> s) & 255) / 255) for s in (16, 8, 0)]


class Model:
    def __init__(s, name, seed=1):
        s.name, s.v, s.f, s.c, s.m, s.r = name, [], [], [], [], random.Random(seed)
        s.stack = [Matrix()]

    # Transformaciones anidadas
    def push(s, loc=(0, 0, 0), rz=0, k=1, rx=0, ry=0):
        s.stack.append(s.stack[-1] @ Matrix.Translation(loc) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Scale(k, 4))

    def pop(s): s.stack.pop()

    def add(s, verts, faces, col, mat=C, out=None, jit=0.05):
        """Añade una pieza. `out`: normal hacia la que miran las caras; sin ella, hacia fuera del centro."""
        vs = [V(p) for p in verts]; mid = sum(vs, V()) / len(vs); base = len(s.v)
        s.v += [s.stack[-1] @ p for p in vs]
        for i, f in enumerate(faces):
            p = [vs[k] for k in f]; n = V()
            for a in range(len(p)): n += p[a].cross(p[(a + 1) % len(p)])
            ref = V(out) if out is not None else sum(p, V()) / len(p) - mid
            if n.dot(ref) < 0: f = f[::-1]
            s.f.append([base + k for k in f])
            h = col[i % len(col)] if isinstance(col, (list, tuple)) else col
            j = 1 if mat == L else 1 + s.r.uniform(-jit, jit)
            s.c.append([min(1, x * j) for x in lin(h)]); s.m.append(mat)

    # Primitivas
    def box(s, c, d, col, mat=C, top=1.0, rz=0, rx=0, ry=0):
        R = Euler((rx, ry, rz)).to_matrix(); q = []
        for z in (-1, 1):
            k = top if z > 0 else 1
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q.append(R @ V((x * d[0] / 2 * k, y * d[1] / 2 * k, z * d[2] / 2)) + V(c))
        s.add(q, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], col, mat)

    def beam(s, a, b, w, h, col, mat=C):
        a, b = V(a), V(b); d = (b - a).normalized(); up = V((0, 0, 1)) if abs(d.z) < 0.95 else V((0, 1, 0))
        x = d.cross(up).normalized(); y = x.cross(d); q = []
        for p in (a, b):
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q.append(p + x * i * w / 2 + y * j * h / 2)
        s.add(q, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], col, mat)

    def cyl(s, a, b, r1, r2, n, col, mat=C, caps=True, turn=0):
        a, b = V(a), V(b); d = (b - a).normalized(); up = V((0, 0, 1)) if abs(d.z) < 0.95 else V((1, 0, 0))
        x = d.cross(up).normalized(); y = d.cross(x); q = []
        for p, r in ((a, r1), (b, r2)):
            for i in range(n): t = turn + i / n * math.tau; q.append(p + (x * math.cos(t) + y * math.sin(t)) * r)
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if r2 < 1e-4: q = q[:n] + [b]; f = [(i, (i + 1) % n, n) for i in range(n)]
        if caps: f.append(tuple(range(n)))
        if caps and r2 >= 1e-4: f.append(tuple(range(n, 2 * n)))
        s.add(q, f, col, mat)

    def ball(s, c, r, col, mat=C, n=6, m=4, rough=0, flat=None):
        r = V(r) if isinstance(r, (tuple, list)) else V((r, r, r)); q = [V((0, 0, 1))]; f = []
        for j in range(1, m):
            t = j / m * math.pi
            for i in range(n): p = (i + (j % 2) * 0.5) / n * math.tau; q.append(V((math.sin(t) * math.cos(p), math.sin(t) * math.sin(p), math.cos(t))))
        q.append(V((0, 0, -1))); e = len(q) - 1; at = lambda j, i: 1 + (j - 1) * n + i % n
        for i in range(n):
            f.append((0, at(1, i), at(1, i + 1))); f.append((e, at(m - 1, i), at(m - 1, i + 1)))
            for j in range(1, m - 1):
                o = j % 2
                f.append((at(j, i), at(j + 1, i + (0 if not o else 0)), at(j, i + 1)) if not o else (at(j, i), at(j + 1, i + 1), at(j, i + 1)))
                f.append((at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)) if not o else (at(j + 1, i), at(j + 1, i + 1), at(j, i)))
        out = []
        for p in q:
            p = p * (1 + s.r.uniform(-rough, rough)); p = V((p.x * r.x, p.y * r.y, p.z * r.z))
            if flat is not None: p.z = max(p.z, flat)
            out.append(p + V(c))
        s.add(out, f, col, mat)

    def prism(s, poly, y0, y1, col, mat=C):
        """Extruye un perfil (x, z) convexo a lo largo de Y."""
        n = len(poly); q = [(x, y0, z) for x, z in poly] + [(x, y1, z) for x, z in poly]
        s.add(q, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], col, mat)

    def sheet(s, a, b, c, d, th, nu=6, nv=3, col=SNOW, drip=0.25, mat=C):
        """Manto de nieve abombado sobre el rectángulo a-b (alto) c-d (alero, irregular)."""
        a, b, c, d = map(V, (a, b, c, d)); nor = (b - a).cross(c - a).normalized()
        if nor.z < 0: nor = -nor
        q = []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, w = i / nu, j / nv; p = a.lerp(b, u).lerp(c.lerp(d, u), w * (1 + (s.r.uniform(-drip, drip * 0.4) / max(0.5, (c - a).length) if j == nv else 0)))
                q.append(p + nor * (0 if i in (0, nu) or j == nv else th * s.r.uniform(0.75, 1.2)) + nor * (0.03 if j else th * 0.6))
        W = nu + 1; f = []
        for j in range(nv):
            for i in range(nu): k = j * W + i; f += [(k, k + 1, k + W), (k + 1, k + W + 1, k + W)]
        s.add(q, f, col, mat, out=nor, jit=0.03)

    def mound(s, c, rx, ry, h, col=SNOW, n=12, rough=0.12, mat=C):
        """Base de nieve: disco irregular con el borde enterrado."""
        q = [(c[0], c[1], c[2] + h)]; f = []
        for ring, (k, z) in enumerate(((0.7, 0.85), (1, -0.25))):
            for i in range(n):
                t = i / n * math.tau; w = k * (1 + s.r.uniform(-rough, rough)); q.append((c[0] + math.cos(t) * rx * w, c[1] + math.sin(t) * ry * w, c[2] + h * z))
        for i in range(n):
            j = (i + 1) % n; f += [(0, 1 + i, 1 + j), (1 + i, 1 + n + i, 1 + n + j, 1 + j)]
        s.add(q, f, col, mat, out=(0, 0, 1), jit=0.025)

    # Piezas compartidas
    def curve(s, a, b, sag, n):
        a, b = V(a), V(b); return [a.lerp(b, i / n) - V((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]

    def lights(s, a, b, sag=0.3, n=6, r=0.09):
        p = s.curve(a, b, sag, n)
        for i in range(n): s.beam(p[i], p[i + 1], 0.035, 0.035, GREEN2)
        for i in range(1, n): s.ball(p[i] - V((0, 0, r)), (r, r, r * 1.3), BULBS[i % 4], L, 4, 2)

    def garland(s, a, b, sag=0.35, n=5, w=0.2, bow=True):
        p = s.curve(a, b, sag, n)
        for i in range(n): s.cyl(p[i], p[i + 1], w / 2, w / 2, 5, (GREEN, GREEN2), caps=False)
        for i in range(1, n): s.ball(p[i] + V((0, -w * 0.45, 0)), 0.07, BULBS[i % 2], L, 4, 2)
        if bow: s.bow(a, 0.28)

    def bow(s, c, k):
        x, y, z = c; y -= 0.12
        for q in (-1, 1): s.box((x + q * k * 0.55, y, z + k * 0.12), (k * 0.8, 0.09, k * 0.55), RED, ry=q * 0.35); s.box((x + q * k * 0.3, y, z - k * 0.6), (k * 0.26, 0.05, k * 0.9), RED, ry=-q * 0.3)
        s.box((x, y - 0.04, z), (k * 0.36, 0.12, k * 0.36), GOLD)

    def wreath(s, c, r):
        q, f, n = [], [], 10
        for i in range(n):
            t = i / n * math.tau
            for j in range(4): a = j / 4 * math.tau; w = r + math.cos(a) * r * 0.27; q.append((c[0] + math.cos(t) * w, c[1] - 0.06 + math.sin(a) * r * 0.22, c[2] + math.sin(t) * w))
        for i in range(n):
            mid = V((c[0] + math.cos((i + .5) / n * math.tau) * r, c[1] - 0.06, c[2] + math.sin((i + .5) / n * math.tau) * r))
            for j in range(4):
                k = [i * 4 + j, i * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + j]; ps = [q[g] for g in k]
                s.add(ps, [(0, 1, 2, 3)], (GREEN, GREEN2)[(i + j) % 2], out=sum(map(V, ps), V()) / 4 - mid)
        s.bow((c[0], c[1] - r * 0.15, c[2] + r * 0.95), r * 0.42)

    def flags(s, a, b, sag=0.4, n=9, k=0.42):
        p = s.curve(a, b, sag, n)
        for i in range(n):
            s.beam(p[i], p[i + 1], 0.04, 0.04, GOLD); m, d = (p[i] + p[i + 1]) / 2, (p[i + 1] - p[i]).normalized() * k * 0.45
            t = [m - d, m + d, m - V((0, 0, k * 1.15))]; col = (RED, GREEN, GOLD)[i % 3]; nn = (t[1] - t[0]).cross(t[2] - t[0])
            s.add(t, [(0, 1, 2)], col, out=nn); s.add(t, [(0, 1, 2)], col, out=-nn)

    def lantern(s, c, k=1.0):
        x, y, z = c
        s.box((x, y, z), (0.3 * k, 0.3 * k, 0.42 * k), GLOW, L, top=1.12)
        s.box((x, y, z - 0.25 * k), (0.42 * k, 0.42 * k, 0.09 * k), DARK)
        for i in (-1, 1):
            for j in (-1, 1): s.beam((x + i * .16 * k, y + j * .16 * k, z - .22 * k), (x + i * .19 * k, y + j * .19 * k, z + .22 * k), .05 * k, .05 * k, DARK)
        s.cyl((x, y, z + 0.21 * k), (x, y, z + 0.45 * k), 0.36 * k, 0.05 * k, 4, DARK, turn=math.pi / 4)
        s.box((x, y, z + 0.47 * k), (0.16 * k, 0.16 * k, 0.1 * k), SNOW)

    def window(s, c, w, h, rz=0, shut=None):
        s.push(c, rz); s.box((0, -.03, 0), (w, .08, h), GLOW, L)
        for x in (-1, 0, 1): s.box((x * w / 2, -.07, 0), (.1 if x else .06, .12, h + .1), WOOD2)
        for z in (-1, 0, 1): s.box((0, -.07, z * h / 2), (w + .14, .12, .1 if z else .06), WOOD2)
        s.box((0, -.13, -h / 2 + .06), (w + .25, .22, .1), SNOW)
        if shut:
            for q in (-1, 1): s.box((q * (w / 2 + .27), -.05, 0), (.4, .08, h), shut)
        s.pop()

    def pine(s, c, h, deco=False, n=8):
        x, y, z = c; r = h * 0.3
        s.cyl((x, y, z - .3), (x, y, z + h * .24), h * .055, h * .04, 6, WOOD2)
        for t in range(4):
            k = 1 - t * .22; z0, z1, a = z + h * (.17 + t * .19), z + h * (.5 + t * .1667), s.r.uniform(0, 1); w = r * k
            low = [(x + math.cos(a + i / (2 * n) * math.tau) * w * (1.05 if i % 2 else .84), y + math.sin(a + i / (2 * n) * math.tau) * w * (1.05 if i % 2 else .84), z0 - (h * .035 if i % 2 else 0)) for i in range(2 * n)]
            q = low + [(x, y, z1)]; s.add(q, [(i, (i + 1) % (2 * n), 2 * n) for i in range(2 * n)] + [tuple(range(2 * n))], [GREEN, GREEN2] * n + [GREEN2])
            s.r.random(); up = (z1 - z0) * .3; q = [(x + (p[0] - x) * (.86 if i % 2 else .62), y + (p[1] - y) * (.86 if i % 2 else .62), z0 + up * (.62 if i % 2 else 1.25) + h * .006) for i, p in enumerate(low)] + [(x, y, z1 + h * .025)]
            s.add(q, [(i, (i + 1) % (2 * n), 2 * n) for i in range(2 * n)], [SNOW, SNOW2] * n, jit=.02)
            if deco and t < 3:
                for i in range(3): b = a + (i + t * .4) / 3 * math.tau; s.ball((x + math.cos(b) * w * 1.0, y + math.sin(b) * w * 1.0, z0 - h * .005), h * .026, (RED, GOLD, 0x3F8FD0)[(i + t) % 3], B, 6, 4)

    def fence(s, a, b, n=3):
        a, b = V(a), V(b)
        for i in range(n + 1):
            p = a.lerp(b, i / n); s.box(p + V((0, 0, .5)), (.2, .2, 1.2), WOOD, rz=s.r.uniform(-.1, .1)); s.box(p + V((0, 0, 1.14)), (.26, .26, .12), SNOW, top=.6)
        for z in (.45, .85): s.beam(a + V((0, 0, z)), b + V((0, 0, z)), .09, .17, (PLANK, WOOD))

    def tyres(s, c, n=3):
        for i in range(n):
            z = c[2] + .17 + i * .34; x = c[0] + s.r.uniform(-.05, .05)
            s.cyl((x, c[1], z - .16), (x, c[1], z + .16), .48, .48, 10, DARK); s.cyl((x, c[1], z + .1), (x, c[1], z + .175), .27, .27, 8, 0x15171A)
        s.cyl((c[0], c[1], c[2] + n * .34 - .01), (c[0], c[1], c[2] + n * .34 + .09), .42, .3, 8, SNOW)

    def gable(s, x, w, y0, y1, zw, zr, over=.55, th=.16, snow=.3):
        """Techo a dos aguas con cumbrera en Y: tablero, tapa y nieve."""
        k = (zr - zw) / (w / 2); e = w / 2 + over
        for q in (-1, 1):
            a, b = (x, y0 - over, zr), (x + q * e, y0 - over, zr - k * e); c, d = (x, y1 + over, zr), (x + q * e, y1 + over, zr - k * e); up = V((0, 0, th))
            pts = [V(p) for p in (a, b, d, c)]; s.add(pts + [p + up for p in pts], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], WOOD)
            s.sheet(*(V(p) + up for p in (a, c, b, d)), snow, 7, 4, drip=.45)
        s.beam((x, y0 - over, zr + th + snow * .45), (x, y1 + over, zr + th + snow * .45), .5, snow * .8, SNOW)


# ------------------------------------------------------------------ pista
def tunel(m):
    """Túnel sobre la pista. Por dentro libra 10.4 m a cada lado."""
    NS, NL, LEN = 14, 8, 24; inn, out = [], []
    for j in range(NL + 1):
        y = -LEN / 2 + LEN * j / NL; edge = j in (0, NL)
        for i in range(NS + 1):
            t = math.pi * i / NS; k = 1 + m.r.uniform(-.02, .04)
            inn.append((math.cos(t) * 10.8 * k, y + (0 if edge else m.r.uniform(-.7, .7)), math.sin(t) * 8.4 * k - 1.3))
            k = 1 + m.r.uniform(-.05, .13); out.append((math.cos(t) * 13.4 * k, y + (m.r.uniform(-.8, .8)), math.sin(t) * 10.9 * k - 1.6))
    W = NS + 1
    for g, sign, cols in ((inn, -1, (ICE2, ICE3, ICE2)), (out, 1, (ICE, ICE2, 0xD6F2FB))):
        for j in range(NL):
            for i in range(NS):
                k = j * W + i; ps = [g[k], g[k + 1], g[k + W + 1], g[k + W]]; mid = sum(map(V, ps), V()) / 4; o = V((mid.x, 0, mid.z + 1.5)) * sign
                snow = sign > 0 and mid.z > 7.4
                for tri in ((0, 1, 2), (0, 2, 3)): m.add([ps[a] for a in tri], [(0, 1, 2)], SNOW if snow else m.r.choice(cols), C if snow else B, out=o, jit=.07)
    for j, sy in ((0, -1), (NL, 1)):
        for i in range(NS):
            k = j * W + i; m.add([inn[k], inn[k + 1], out[k + 1], out[k]], [(0, 1, 2, 3)], (ICE, 0xE2F6FC)[i % 2], B, out=(0, sy, 0), jit=.05)
        for i in range(2, NS - 1):
            p = V(inn[j * W + i]); h = m.r.uniform(.6, 1.7)
            for q in (0, .7): m.cyl((p.x + q, p.y - sy * .4, p.z + .25), (p.x + q, p.y - sy * .4, p.z - h * (1 - q * .5)), .2, 0, 5, ICE, B, caps=False)
        q = [V(inn[j * W + i]) * .985 + V((0, sy * .25, .1)) for i in range(2, NS - 1, 2)]
        for a, b in zip(q, q[1:]): m.lights(a, b, .35, 5, .15)
    for y in (-6, 0, 6):  # luz interior: dentro no llega el sol
        for x in (-6.5, 0, 6.5): z = 8.2 * math.sqrt(1 - (x / 10.8) ** 2) - 1.75; m.lantern((x, y, z), 1.5)
    for sx in (-1, 1):
        for y in (-11, -5, 2, 8.5, 12): m.mound((sx * 13.4, y, -1.5), 2.6, 3.4, m.r.uniform(1.4, 2.4), SNOW, 8)
        for y in (-12.2, 12.2): m.cyl((sx * 12.3, y, -1.6), (sx * 12.1, y, m.r.uniform(2, 3.4)), 1.3, .55, 5, (ICE, ICE2), B)


def puente(m):
    """Tramo de 4 m: se repite a lo largo de la pista."""
    for i in range(8):
        y = -1.75 + i * .5
        for sx in (-1, 1): m.box((sx * 8.45, y, -.07), (3.1, .44, .14), m.r.choice((PLANK, WOOD, 0x966339)))
    m.box((0, 0, -.45), (19.4, 4.02, .5), WOOD2)
    for sx in (-1, 1):
        m.box((sx * 9.85, 0, -.35), (.45, 4.02, .8), WOOD)
        m.cyl((sx * 9.85, 0, -1), (sx * 9.85, 0, 1.75), .26, .23, 7, WOOD); m.ball((sx * 9.85, 0, 1.78), (.36, .36, .24), SNOW, C, 7, 4)
        m.sheet((sx * 9.6, -2, .07), (sx * 9.6, 2, .07), (sx * 10.1, -2, .07), (sx * 10.1, 2, .07), .16, 5, 2, drip=.1)
        for z, w in ((1.25, .15), (.65, .13)):
            p = m.curve((sx * 9.85, -2, z - .14), (sx * 9.85, 2, z - .14), -.14, 4)
            for a, b in zip(p, p[1:]): m.beam(a, b, w, w, PLANK)
        m.garland((sx * 9.68, 0, 1.4), (sx * 9.68, 2, 1.2), .22, 4, .2, False); m.garland((sx * 9.68, -2, 1.2), (sx * 9.68, 0, 1.4), .22, 4, .2, False)
    for sx in (-6, 6): m.cyl((sx, 0, -7), (sx, 0, -.6), .42, .36, 7, WOOD2)
    for q in (-1, 1): m.beam((q * 6, 0, -5.6), (-q * 6, 0, -1), .25, .35, WOOD)


def rampa(m):
    """4.8 m de ancho, 6 de largo; sube 1.35 hacia el frente (-Y)."""
    H = lambda y: 1.35 * ((3 - y) / 6) ** 1.35; N = 8; ys = [3 - 6 * i / N for i in range(N + 1)]
    for a, b in zip(ys, ys[1:]):
        m.add([(-2.05, a, H(a) + .03), (2.05, a, H(a) + .03), (2.05, b, H(b) + .03), (-2.05, b, H(b) + .03)], [(0, 1, 2, 3)], SNOW, out=(0, 0, 1), jit=.02)
        for sx in (-1, 1):
            col = (RED, SNOW)[ys.index(a) % 2]; q = [(sx * x, y, H(y) + z) for y in (a, b) for x, z in ((2.0, .03), (2.0, .2), (2.42, .2), (2.42, -.12))]
            m.add(q, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], col)
    m.add([(-2.05, -3, 1.38), (2.05, -3, 1.38), (2.05, -3, 0), (-2.05, -3, 0)], [(0, 1, 2, 3)], WOOD, out=(0, -1, 0))
    for sx in (-1, 1):
        for y in (-2.8, -.8): m.box((sx * 2.2, y, H(y) / 2 - .1), (.24, .24, H(y)), WOOD2)
        m.add([(sx * 2.06, y, z) for y, z in [(p, H(p)) for p in ys] + [(-3, 0)]], [tuple(range(N + 2))], PLANK, out=(sx, 0, 0))
        m.beam((sx * 2.24, -2.8, .12), (sx * 2.24, -.8, .5), .1, .16, WOOD)
    z = lambda y: H(y) + .075
    m.add([(-1, 1.7, z(1.7) - .02), (1, 1.7, z(1.7) - .02), (1, -.6, z(-.6) - .02), (-1, -.6, z(-.6) - .02)], [(0, 1, 2, 3)], 0x59636F, out=(0, 0, 1))
    m.add([(-1, -.6, z(-.6) - .02), (1, -.6, z(-.6) - .02), (1, -2.8, z(-2.8) - .02), (-1, -2.8, z(-2.8) - .02)], [(0, 1, 2, 3)], 0x59636F, out=(0, 0, 1))
    for y in (1.35, -.15, -1.65):
        for sx in (-1, 1): m.add([(0, y - .75, z(y - .75) + .02), (sx * .8, y, z(y) + .02), (sx * .8, y + .42, z(y + .42) + .02), (0, y - .33, z(y - .33) + .02)], [(0, 1, 2, 3)], 0x4DFF7C, L, out=(0, 0, 1))


def arco_luces(m):
    """Postes a ambos lados y guirnaldas de focos cruzando la pista."""
    for sx in (-1, 1):
        for i in range(7): m.cyl((sx * 11.6, 0, -1 + i * 1.3), (sx * 11.6, 0, .3 + i * 1.3), .22, .22, 8, (RED, SNOW)[i % 2], caps=False)
        m.ball((sx * 11.6, 0, 8.3), .42, GOLD, B, 8, 5); m.mound((sx * 11.6, 0, -.6), 1.4, 1.4, 1, SNOW, 8); m.bow((sx * 11.6, -.15, 5), .5)
        m.beam((sx * 11.6, 0, 6), (sx * 10.4, 0, 6), .1, .1, DARK); m.lantern((sx * 10.4, 0, 5.45), 1.4)
    for y, z, sag in ((0, 7.9, 1.5), (.05, 7.2, 1.9)): m.lights((-11.6, y, z), (11.6, y, z), sag, 18, .16)
    m.ball((0, 0, 6.05), .5, (GLOW,), L, 6, 4)


# ----------------------------------------------------------- arquitectura
def chalet(m):
    m.mound((0, 0, -.5), 8.6, 6.4, .7)
    def house(x, w, y0, y1, zw, zr):
        m.box((x, (y0 + y1) / 2, .1), (w + .3, y1 - y0 + .3, 1.2), (STONE, STONE2)); h = w / 2
        m.prism([(x - h, .6), (x + h, .6), (x + h, zw), (x, zr), (x - h, zw)], y0, y1, CREAM)
        for q in (-1, 1):
            for y in (y0, y1): m.box((x + q * h, y, (zw + .6) / 2), (.3, .3, zw - .5), WOOD)
            m.beam((x + q * h, y0 - .06, zw), (x, y0 - .06, zr), .2, .28, WOOD)
        m.beam((x - h, y0 - .06, zw), (x + h, y0 - .06, zw), .2, .28, WOOD); m.beam((x, y0 - .07, zw), (x, y0 - .07, zr - .2), .18, .2, WOOD)
        m.gable(x, w, y0, y1, zw, zr)
        for q in (-1, 1): e = h + .5; k = (zr - zw) / h; m.lights((x + q * e, y0 - .62, zr - k * e), (x, y0 - .62, zr - .05), .12, 7, .1)
    house(1.6, 5.8, -2.6, 3.2, 4.6, 7.9); house(-3.2, 4.4, -1.7, 2.7, 2.7, 5)
    m.box((1.6, -2.72, 1.5), (1.25, .2, 2.3), RED); m.box((1.6, -2.68, 1.55), (1.6, .16, 2.6), WOOD2); m.ball((2.05, -2.86, 1.45), .07, GOLD, B, 5, 3); m.wreath((1.6, -2.88, 1.95), .34)
    m.box((1.6, -3.3, .1), (2.2, 1.3, .4), STONE)
    for x in (-.25, 3.45): m.window((x, -2.62, 1.75), 1, 1.15, shut=RED)
    m.box((1.6, -3.1, 3.05), (4.6, 1.1, .16), PLANK); m.box((1.6, -3.6, 3.95), (4.6, .12, .12), WOOD); m.box((1.6, -3.62, 4.05), (4.5, .2, .1), SNOW, top=.8)
    for i in range(11): m.box((-.6 + i * .44, -3.6, 3.5), (.1, .08, .8), WOOD)
    for x in (-.6, 3.8): m.beam((x, -3.5, 3), (x, -2.6, 2.2), .14, .16, WOOD2)
    m.garland((-.6, -3.7, 3.95), (1.6, -3.7, 3.95), .3); m.garland((1.6, -3.7, 3.95), (3.8, -3.7, 3.95), .3)
    for x in (.75, 2.45): m.window((x, -2.62, 4.05), .95, 1.2)
    m.wreath((1.6, -2.74, 6), .55)
    m.window((-3.2, -1.72, 1.7), 1.2, 1.1, shut=GREEN); m.wreath((-3.2, -1.82, 3.5), .42)
    for y in (-.8, 1.6): m.window((4.52, y, 1.9), 1, 1.1, math.pi / 2); m.window((-5.42, y * .7 + .3, 1.7), .9, 1, -math.pi / 2)
    m.box((.1, 1.4, 7.6), (1, 1, 3.2), (STONE, STONE2)); m.box((.1, 1.4, 9.25), (1.3, 1.3, .3), STONE2); m.box((.1, 1.4, 9.5), (1.15, 1.15, .25), SNOW, top=.75)
    for x, y, c, r in ((-1.2, -3.2, 0x3F8FD0, GOLD), (-.4, -3.7, RED, GOLD), (-1.1, -4.1, GREEN, RED)): m.box((x, y, .45), (.7, .7, .65), c); m.box((x, y, .45), (.16, .73, .68), r); m.box((x, y, .45), (.73, .16, .68), r); m.bow((x, y - .02, .85), .16)
    m.pine((-6.7, .8, 0), 4.6); m.pine((6.4, 1.4, 0), 5.2); m.fence((-6.8, -3.4, 0), (-2.6, -4.6, 0), 4); m.fence((3.6, -4.6, 0), (6.6, -2.6, 0), 3)


def gradas(m):
    m.mound((0, 0, -.6), 6.6, 4.3, .7)
    for i in range(5):
        y, z = -1.9 + i * .95, .75 + i * .62
        m.box((0, y, z), (9, .8, .14), (PLANK, WOOD)); m.box((0, y + .36, z - .32), (9, .1, .56), WOOD2)
        for x in m.r.sample([-3.8, -2.6, -1.4, 1.4, 2.6, 3.8], 2): m.mound((x, y, z + .03), .65, .36, .16, SNOW, 7)
        m.box((0, y - .42, z - .3), (1.1, .3, .12), PLANK)
    for sx in (-1, 1):
        for y, h in ((-2.3, 1.5), (0, 3), (2.4, 4.3)): m.box((sx * 4.55, y, h / 2 - .2), (.24, .24, h), WOOD)
        m.beam((sx * 4.6, -2.3, 1.5), (sx * 4.6, 2.4, 4.45), .16, .2, PLANK); m.beam((sx * 4.6, -2.3, 1.63), (sx * 4.6, 2.4, 4.58), .2, .08, SNOW)
        m.beam((sx * 4.6, 2.3, .1), (sx * 4.6, -1.8, 1), .14, .18, WOOD2); m.beam((sx * 4.6, -2, 0), (sx * 4.6, 2.3, 2.7), .14, .18, WOOD2)
        m.cyl((sx * 4.55, 2.5, 0), (sx * 4.55, 2.5, 7), .13, .1, 7, WOOD); m.ball((sx * 4.55, 2.5, 7.1), .2, GOLD, B, 6, 4)
        m.box((sx * 5.05, 2.5, 5.9), (.75, .06, 1.6), RED); m.box((sx * 5.05, 2.46, 6), (.3, .05, .3), GOLD, ry=.785); m.box((sx * 5.05, 2.46, 5.4), (.5, .05, .1), GOLD)
    m.box((0, 2.5, 4.1), (9.2, .16, 1.1), PLANK); m.box((0, 2.5, 4.72), (9.2, .32, .16), SNOW, top=.8)
    for a in (-4.5, 0): m.garland((a, 2.36, 4.4), (a + 4.5, 2.36, 4.4), .45)
    m.flags((-4.55, 2.5, 6.8), (4.55, 2.5, 6.8), .8, 13, .5)
    m.box((0, -2.5, .55), (9.3, .14, 1.25), (PLANK, WOOD)); m.box((0, -2.5, 1.22), (9.3, .32, .14), SNOW, top=.85)
    for i in range(5):
        p = m.curve((-4.5 + i * 1.8, -2.62, 1.05), (-2.7 + i * 1.8, -2.62, 1.05), .4, 5)
        for a, b in zip(p, p[1:]): m.add([a, b, b - V((0, 0, .3)), a - V((0, 0, .3))], [(0, 1, 2, 3)], (RED, 0xA82420), out=(0, -1, 0))
        m.bow((-4.5 + i * 1.8, -2.6, 1.05), .2)


def publico(m):
    """Espectadores de las gradas; nodo aparte para que salten."""
    fur = (0x9A6B43, 0x8D939C, 0xD98A4A, 0xE9E3D8, 0x6E5138); coat = (RED, GREEN, 0x3F7FC4, GOLD, 0x8A4FB0)
    for i in range(5):
        for x in (-3.7, -2.5, -1.3, 1.3, 2.5, 3.7):
            if m.r.random() < .28: continue
            y, z = -1.85 + i * .95, .82 + i * .62; f, c = m.r.choice(fur), m.r.choice(coat); x += m.r.uniform(-.15, .15)
            m.cyl((x, y, z), (x, y, z + .62), .3, .2, 6, c); m.ball((x, y, z + .85), (.26, .25, .25), f, C, 6, 4); m.ball((x, y - .22, z + .8), (.11, .1, .09), 0xF2E6D2, C, 5, 3)
            ear = m.r.choice((.12, .16, .38))
            for q in (-1, 1): m.box((x + q * .15, y, z + 1.03 + ear / 2), (.12, .07, ear), f, top=.6); m.box((x + q * .1, y - .235, z + .92), (.05, .04, .07), DARK); m.beam((x + q * .24, y, z + .48), (x + q * .42, y - .08, z + .95), .11, .11, c)
            if m.r.random() < .5: m.cyl((x, y, z + 1.03), (x + .05, y + .05, z + 1.4), .23, .04, 6, m.r.choice((RED, GREEN))); m.ball((x + .05, y + .05, z + 1.42), .08, SNOW, C, 5, 3)


def boxes(m):
    m.box((0, -1.2, -.35), (17, 10.4, .8), SLATE)
    for i in range(8): m.box((-7.4 + i * 2.1, -5.9, .06), (1.1, .16, .02), SNOW)
    m.box((0, -3.4, .06), (15.4, .13, .02), GOLD)
    m.box((0, 3.3, 2.1), (14, .4, 4.2), CREAM)
    for sx in (-1, 1): m.box((sx * 6.9, .7, 2.1), (.4, 5.4, 4.2), CREAM); m.box((sx * 6.9, .7, .5), (.5, 5.5, 1), RED); m.window((sx * 7.12, .8, 2.4), 1.3, 1.1, sx * math.pi / 2)
    for i in range(4): x = -6.9 + i * 4.6; m.box((x, -2, 2.1), (.75, .75, 4.2), CREAM); m.box((x, -2, .5), (.86, .86, 1), RED); m.lantern((x, -2.6, 2.7), 1.1)
    m.box((0, -2, 4.1), (14.6, .8, .6), WOOD); m.box((0, .7, .05), (13.4, 5, .04), 0x6A727E)
    for i in range(3): m.garland((-6.9 + i * 4.6, -2.45, 3.95), (-2.3 + i * 4.6, -2.45, 3.95), .5, 7, .24)
    m.bow((6.9, -2.45, 3.95), .3)
    # Techo a dos aguas con cumbrera en X
    for q in (-1, 1):
        a = [V(p) for p in ((-7.8, .7, 6.6), (7.8, .7, 6.6), (7.8, .7 + q * 3.7, 4.2), (-7.8, .7 + q * 3.7, 4.2))]; up = V((0, 0, .22))
        m.add(a + [p + up for p in a], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], SLATE)
        for j in range(1, 5):
            for i in range(13): w = j / 5; m.box((-7.2 + i * 1.2 + (j % 2) * .3, .7 + q * 3.7 * w, 6.83 - 2.4 * w), (1.08, .74, .08), m.r.choice((SLATE, 0x565F6C, 0x414852)), rx=-q * .575)
        at = lambda x, w: V((x, .7 + q * 3.7 * w, 6.86 - 2.4 * w))
        for x0, x1, w0, w1 in ((-7.8, -3.4, 0, .62), (2.2, 7.8, 0, .5), (-6.4, -4, .75, 1.04), (4.4, 7.4, .72, 1.05)): m.sheet(at(x0, w0), at(x1, w0), at(x0, w1), at(x1, w1), .3, 6, 3, drip=.6)
    for sx in (-1, 1): m.add([(sx * 7, -2.2, 4.2), (sx * 7, 3.6, 4.2), (sx * 7, .7, 6.5)], [(0, 1, 2)], CREAM, out=(sx, 0, 0)); m.beam((sx * 7.82, .7, 6.6), (sx * 7.82, -3, 4.2), .14, .34, WOOD); m.beam((sx * 7.82, .7, 6.6), (sx * 7.82, 4.4, 4.2), .14, .34, WOOD)
    # Torre del reloj
    m.box((0, .2, 7.2), (2.5, 2.5, 2.8), CREAM)
    for x in (-1, 1):
        for y in (-1, 1): m.box((x * 1.2, .2 + y * 1.2, 7.2), (.26, .26, 2.8), WOOD)
    m.cyl((0, -1.04, 7.5), (0, -1.16, 7.5), .85, .85, 14, GOLD); m.cyl((0, -1.1, 7.5), (0, -1.2, 7.5), .7, .7, 14, SNOW)
    for t in range(12): a = t / 12 * math.tau; m.box((math.sin(a) * .56, -1.21, 7.5 + math.cos(a) * .56), (.05, .03, .12), DARK, ry=a)
    m.beam((0, -1.22, 7.5), (0, -1.22, 7.98), .07, .03, DARK); m.beam((0, -1.22, 7.5), (.28, -1.22, 7.62), .08, .03, DARK)
    m.cyl((0, .2, 8.6), (0, .2, 8.85), 2.25, 2.1, 4, SNOW, turn=math.pi / 4); m.cyl((0, .2, 8.8), (0, .2, 11.4), 1.75, .1, 4, SLATE, turn=math.pi / 4); m.cyl((0, .2, 10.3), (0, .2, 12), .85, 0, 4, SNOW, turn=math.pi / 4)
    # Letrero con bandera a cuadros
    m.box((0, -2.75, 5.05), (3.5, .24, 1.15), GOLD); m.box((0, -2.85, 5.05), (3.2, .2, .9), RED)
    for i in range(6):
        for j in range(3): m.box((-.55 + i * .22, -2.97, 4.83 + j * .22), (.22, .03, .22), (SNOW, DARK)[(i + j) % 2])
    for x in (-1.2, 1.2): m.box((x, -2.97, 5.05), (.36, .03, .36), GOLD, ry=.785)
    m.box((0, -2.75, 5.68), (3.5, .4, .16), SNOW, top=.85)
    for x, y, c in ((-5.8, 2.4, 0x3F7FC4), (-3.4, 2.5, RED), (-1.3, 2.4, RED), (1.4, 2.5, 0x3F7FC4), (3.6, 2.4, RED), (5.6, 2.5, RED), (-2.3, -2.9, RED), (2.4, -2.9, RED)):
        m.box((x, y, .75), (1.1, .65, 1.35), c)
        for z in (.4, .75, 1.1): m.box((x, y - .34, z), (.95, .04, .06), SNOW2)
    for x in (-4.6, 0, 4.6): m.box((x, .6, 3.9), (2.4, .22, .1), 0xFFF1C8, L)
    m.tyres((-7.9, -3, .05), 4); m.tyres((7.7, -3, .05), 4); m.tyres((7.9, -4.2, .05), 2)


def molino(m):
    m.mound((0, 0, -.5), 4.2, 4, .7)
    m.cyl((0, 0, -.4), (0, 0, 1.1), 2.75, 2.6, 10, (STONE, STONE2)); m.cyl((0, 0, 1.1), (0, 0, 2.6), 2.45, 2.3, 10, CREAM)
    m.cyl((0, 0, 2.55), (0, 0, 3.7), 3.1, 1.9, 10, (SNOW, SNOW2)); m.cyl((0, 0, 2.4), (0, 0, 2.58), 2.95, 3.1, 10, WOOD)
    m.cyl((0, 0, 3.4), (0, 0, 7.2), 1.95, 1.4, 10, (CREAM, 0xDCCBA9))
    m.cyl((0, 0, 7.1), (0, 0, 7.9), 1.7, 1.75, 10, WOOD2); m.ball((0, 0, 7.8), (1.95, 1.95, 1.75), (SNOW, SNOW2), C, 10, 6, 0, 0)
    m.cyl((0, -1.2, 7.5), (0, -2.25, 7.5), .3, .22, 7, WOOD2)
    m.box((0, -2.74, 1.05), (1.2, .3, 2), WOOD); m.box((0, -2.64, 1.1), (1.5, .4, 2.3), WOOD2); m.wreath((0, -2.94, 1.5), .3)
    m.window((0, -1.68, 5.1), .8, .95); m.box((0, -1.85, 4.1), (.42, .1, .42), GOLD, ry=.785)
    for i in range(10):
        a, b = (-math.pi / 2 + (i + k) / 10 * math.tau for k in (0, 1)); m.lights((math.cos(a) * 3.1, math.sin(a) * 3.1, 2.42), (math.cos(b) * 3.1, math.sin(b) * 3.1, 2.42), .22, 4, .1)
    m.beam((1.2, 1.2, 7.4), (3.2, 2.6, 0), .16, .16, WOOD)
    m.fence((-4, -1, 0), (-1.8, -3.2, 0), 3); m.fence((2, -3.2, 0), (4, -1, 0), 3); m.cyl((2.4, -2.9, -.1), (2.4, -2.9, .8), .36, .36, 8, WOOD); m.cyl((2.4, -2.9, .8), (2.4, -2.9, .95), .34, .2, 8, SNOW)


def aspas(m):
    """Origen en el eje, para girarlas en el juego."""
    m.cyl((0, .15, 0), (0, -.35, 0), .42, .34, 8, WOOD); m.ball((0, -.36, 0), .2, GOLD, B, 6, 4)
    for i in range(4):
        m.push(ry=i * math.pi / 2 + .4); m.beam((0, 0, 0), (0, 0, 4.7), .16, .2, WOOD)
        for x in (.18, .95): m.beam((x, -.05, 1.1), (x, -.05, 4.7), .08, .09, PLANK)
        for k in range(8): m.beam((0, -.05, 1.15 + k * .5), (.98, -.05, 1.15 + k * .5), .07, .08, PLANK)
        m.add([(.2, 0, 1.2), (.93, 0, 1.2), (.93, 0, 4.6), (.2, 0, 4.6)], [(0, 1, 2, 3)], CREAM, out=(0, -1, 0)); m.add([(.2, .01, 1.2), (.93, .01, 1.2), (.93, .01, 4.6), (.2, .01, 4.6)], [(0, 1, 2, 3)], CREAM, out=(0, 1, 0)); m.pop()


# --------------------------------------------------------------- utilería
def pinos(m):
    m.mound((0, 0, -.5), 6, 3.8, .65)
    for x, y, h in ((0, .8, 7), (-3, .3, 5.6), (3.2, .6, 5.5), (-1.6, -1.4, 4.1), (1.7, -1.6, 3.7)): m.pine((x, y, 0), h, True)
    m.fence((-5, -1.6, 0), (-2.4, -3, 0), 3); m.fence((2.6, -3, 0), (5, -1.6, 0), 3)


def cascada(m):
    m.mound((0, -1.5, -.6), 9, 6, .6)
    def rock(x, y, h, r):
        m.cyl((x, y, -.8), (x + m.r.uniform(-.15, .15), y + .1, h), r * 1.15, r * .85, 6, (STONE, STONE2, 0x767E8B), turn=m.r.random()); m.cyl((x, y, h - .1), (x, y + .1, h + .5), r * 1.05, r * .6, 7, SNOW, turn=m.r.random())
    for sx in (-1, 1):
        for x, y, h, r in ((3.6, .8, 7.4, 1.5), (5.4, 1.3, 6.4, 1.5), (4.6, -.6, 5, 1.3), (6.6, .1, 4, 1.4), (5.8, -1.7, 2.6, 1.2), (7.7, -1.2, 1.7, 1.1), (4.4, -2.6, 1.3, .9)): rock(sx * x + m.r.uniform(-.2, .2), y, h * m.r.uniform(.92, 1.05), r)
    for x in (-2, 0, 2): rock(x, 2.6, 7.6, 1.7)
    m.box((0, 1.4, 7.1), (5.8, 3, .3), ICE2, B)
    for i in range(11):
        x = -2.7 + i * .54; y = .15 + .35 * math.cos(i * 1.9); z = m.r.uniform(.1, .5)
        m.cyl((x, y + 1.1, 6.95), (x, y, 6.5), .42, .46, 6, (ICE, ICE2), B, False); m.cyl((x, y, 6.62), (x, y - .2, z), .46, .3 + m.r.random() * .2, 6, (ICE, ICE2, 0xDDF5FC), B, False)
    for i in range(9): m.ball((-2.8 + i * .7, -.5 - m.r.random() * .5, .15), (.6, .55, m.r.uniform(.4, .85)), (0xE6F8FD, ICE), B, 6, 4, .12)
    for i in range(14): x = m.r.choice((-1, 1)) * m.r.uniform(3, 6.4); m.cyl((x, -.65, 5 if abs(x) < 4.8 else 3.6), (x, -.7, m.r.uniform(2, 3.4)), .15, 0, 5, ICE, B, False)
    q = [(math.cos(i / 14 * math.tau) * 4.2 * m.r.uniform(.88, 1.1), -2.9 + math.sin(i / 14 * math.tau) * 2.5 * m.r.uniform(.88, 1.1), .2) for i in range(14)]
    m.add(q + [(0, -2.9, .2)], [(i, (i + 1) % 14, 14) for i in range(14)], (ICE2, ICE3, ICE2), B, out=(0, 0, 1))


def refugio(m):
    m.mound((0, 0, -.5), 6, 4.2, .62)
    TAN, TAN2 = 0xC9965A, 0xA9773F; H, W = 3.7, 2.1
    for q in (-1, 1):
        a, b, c, d = (-1, -1.6, H), (-1, 2.4, H), (-1 + q * W * 1.08, -1.6, 1.25), (-1 + q * W * 1.08, 2.4, 1.25)
        m.add([a, b, d, c], [(0, 1, 2, 3)], TAN, out=(q, 0, .7)); m.add([a, b, d, c], [(0, 1, 2, 3)], TAN2, out=(-q, 0, -.7)); m.sheet(a, b, c, d, .28, 6, 4, drip=.3)
        m.add([c, d, (-1 + q * W * 1.15, 2.4, 0), (-1 + q * W * 1.15, -1.6, 0)], [(0, 1, 2, 3)], (TAN2,), out=(q, 0, 0))
        for y in (-1.7, 2.5): m.beam((-1 + q * 2.5, y, 0), (-1 - q * .4, y, H + .6), .16, .16, WOOD)
        m.add([(-1 + q * .45, -1.62, 0), (-1 + q * W * 1.12, -1.62, 0), (-1 + q * W * 1.06, -1.62, 1.3), (-1, -1.62, H)], [(0, 1, 2, 3)], TAN, out=(0, -1, 0))
        m.beam((-1 + q * 2.3, -1.6, 1.3), (-1 + q * 3.3, -2.3, .05), .05, .05, CREAM); m.box((-1 + q * 3.3, -2.3, .2), (.12, .12, .5), WOOD)
        m.lights((-1 + q * 2.25, -1.8, 1.25), (-1, -1.8, H), .15, 7, .09)
    m.add([(-3.2, 2.4, 0), (1.2, 2.4, 0), (1.2, 2.4, 1.3), (-1, 2.4, H), (-3.2, 2.4, 1.3)], [(0, 1, 2, 3, 4)], TAN2, out=(0, 1, 0)); m.add([(-3.2, 2.39, 0), (1.2, 2.39, 0), (-1, 2.39, H)], [(0, 1, 2)], 0x6F4A26, out=(0, -1, 0))
    m.box((-1, .6, .5), (1.6, .6, .15), PLANK); m.beam((-1, -1.8, H + .1), (-1, 2.6, H + .1), .13, .13, WOOD); m.lantern((-1, -1.4, 2.5), .9)
    for i in range(9): t = i / 9 * math.tau; m.ball((2.8 + math.cos(t) * .85, -1.4 + math.sin(t) * .85, .15), (.28, .26, .24), (STONE, STONE2), C, 6, 4, .1)
    for i in range(5): t = i / 5 * math.tau; m.cyl((2.8 + math.cos(t) * .6, -1.4 + math.sin(t) * .6, .12), (2.8, -1.4, .75), .11, .09, 6, WOOD2)
    m.ball((2.8, -1.4, .16), (.55, .55, .12), 0xFF7A2A, L, 8, 3)
    for z, n in ((0, 3), (1, 2), (2, 1)):
        for i in range(n): y = .9 + (i - (n - 1) / 2) * .5; m.cyl((3.7, y, .3 + z * .42), (5.3, y, .3 + z * .42), .24, .24, 7, [WOOD] * 7 + [0xD9A870] * 2)
    m.sheet((3.7, .7, 1.4), (5.3, .7, 1.4), (3.7, 1.15, 1.36), (5.3, 1.15, 1.36), .1, 4, 2, drip=.05)


def llama(m):
    for x, y, h, r, c in ((0, 0, 1.7, .46, 0xFF7A1E), (.24, .06, 1.15, .27, 0xFF9A2E), (-.24, -.04, 1.05, .27, 0xFF9A2E), (.02, -.3, .95, .26, 0xFFD04A), (0, .24, 1, .24, 0xFFD04A)):
        m.cyl((x, y, 0), (x, y, h * .3), r * .65, r, 6, c, L); m.cyl((x, y, h * .3), (x + m.r.uniform(-.1, .1), y, h), r, 0, 6, c, L, False)


def montana(m):
    """Macizo de tres picos, unos 100 m de ancho."""
    GREY = (0x8794A6, 0x738194, 0x9AA6B6)
    for x, y, h, r in ((0, 0, 58, 36), (-30, 6, 38, 26), (29, 5, 41, 27), (-13, -12, 27, 20), (14, -14, 24, 19)):
        n = 9; rings = [(1, 0), (.74, .2), (.5, .44), (.27, .7), (0, 1)]; pts = []
        for k, z in rings[:-1]: pts.append([(x + math.cos(i / n * math.tau) * r * k * m.r.uniform(.8, 1.2), y + math.sin(i / n * math.tau) * r * k * m.r.uniform(.8, 1.2), h * (z + (m.r.uniform(-.05, .06) if k < 1 else -.03))) for i in range(n)])
        for a in range(3):
            for i in range(n):
                j = (i + 1) % n; q = [pts[a][i], pts[a][j], pts[a + 1][j], pts[a + 1][i]]
                for t in ((0, 1, 2), (0, 2, 3)): mid = sum((V(q[g]) for g in t), V()) / 3; m.add([q[g] for g in t], [(0, 1, 2)], m.r.choice((SNOW, SNOW, SNOW2)) if mid.z > h * m.r.uniform(.42, .62) or mid.z < h * .1 else m.r.choice(GREY), out=(mid.x - x, mid.y - y, r * .5), jit=.05)
        for i in range(n): m.add([pts[3][i], pts[3][(i + 1) % n], (x, y, h)], [(0, 1, 2)], (SNOW, SNOW2)[i % 2], out=(math.cos((i + .5) / n * math.tau), math.sin((i + .5) / n * math.tau), .5))


def cabana(m):
    """Casa sencilla para el pueblo del fondo."""
    m.box((0, 0, .1), (5.3, 5.8, 1.2), STONE); m.prism([(-2.5, .6), (2.5, .6), (2.5, 3), (0, 5.4), (-2.5, 3)], -2.7, 2.7, WOOD); m.gable(0, 5, -2.7, 2.7, 3, 5.4, .5, .14, .35)
    for x in (-1.4, 1.4): m.window((x, -2.72, 1.8), .9, 1)
    m.box((0, -2.75, 1.4), (1, .14, 2), WOOD2); m.window((0, -2.72, 3.8), .8, .8)
    for q in (-1, 1): m.window((q * 2.52, 0, 1.8), 1.4, 1, q * math.pi / 2)
    m.box((1.3, 1, 5.2), (.8, .8, 2.2), STONE2); m.box((1.3, 1, 6.4), (.9, .9, .25), SNOW, top=.7)


def iglesia(m):
    m.box((0, 3, .1), (5.4, 8.4, 1.2), STONE); m.prism([(-2.5, .6), (2.5, .6), (2.5, 3.8), (0, 6.4), (-2.5, 3.8)], -1, 7, CREAM); m.gable(0, 5, -1, 7, 3.8, 6.4, .4, .14, .35)
    m.box((0, -1.8, 4.6), (2.9, 2.9, 9.4), CREAM)
    for x in (-1, 1):
        for y in (-1, 1): m.box((x * 1.42, -1.8 + y * 1.42, 4.6), (.24, .24, 9.4), WOOD)
    m.box((0, -1.8, 9.4), (3.4, 3.4, .3), SNOW); m.cyl((0, -1.8, 9.5), (0, -1.8, 14.5), 2.3, 0, 4, 0xA83A32, turn=math.pi / 4); m.cyl((0, -1.8, 12), (0, -1.8, 14.8), 1.25, 0, 4, SNOW, turn=math.pi / 4)
    m.ball((0, -1.8, 15), .42, GLOW, L, 4, 2)
    m.box((0, -3.3, 1.5), (1.3, .16, 2.4), RED); m.window((0, -3.27, 4.6), .9, 1.6); m.window((0, -3.27, 7.7), 1, 1.2)
    for q in (-1, 1):
        for y in (1, 3.4, 5.8): m.window((q * 2.52, y, 2.4), .8, 1.6, q * math.pi / 2)


# ------------------------------------------------------------------ cielo
def nube(m):
    for x, y, z, r in ((0, 0, 2, 5), (-5, .4, .6, 3.6), (5, 0, .8, 3.8), (-8.6, 0, -.2, 2.2), (8.8, .3, -.1, 2.4), (2.4, -1.8, .4, 3.4), (-2.4, -1.6, .2, 3)): m.ball((x, y, z), (r, r * .8, r * .8), (0xFFFFFF, 0xF3F6FC, 0xE6EDF8), C, 8, 6, .07, -r * .3 - z * .5)


def nube_ligera(m):
    for x, z, r, h in ((0, 0, 9, 1.1), (6, .8, 6, .8), (-7, -.5, 6, .7), (2, 1.5, 4.5, .9)): m.ball((x, 0, z), (r, r * .3, h), (0xFFFFFF, 0xEDF3FA), C, 9, 4, .05)


def globo(m, c1, c2):
    n, prof = 12, [(0, 8.6), (1.6, 8.3), (2.9, 7.2), (3.3, 5.6), (2.9, 4), (1.9, 2.5), (.95, 1.3)]
    for a, b in zip(prof, prof[1:]):
        for i in range(n):
            q = [(math.cos((i + d) / n * math.tau) * r, math.sin((i + d) / n * math.tau) * r, z) for (r, z), d in ((a, 0), (a, 1), (b, 1), (b, 0))]
            if a[0] == 0: q = q[1:]
            mid = sum(map(V, q), V()) / len(q); m.add(q, [tuple(range(len(q)))], (c1, c2)[i % 2], out=mid - V((0, 0, 5)))
    for i in range(6):
        a, b = i / 6 * math.tau, (i + 1) / 6 * math.tau; p = m.curve((math.cos(a) * 3.4, math.sin(a) * 3.4, 5.7), (math.cos(b) * 3.4, math.sin(b) * 3.4, 5.7), .3, 4)
        for u, w in zip(p, p[1:]): k = [V((v.x, v.y, 0)).normalized() * 3.4 + V((0, 0, v.z)) for v in (u, w)]; m.cyl(k[0], k[1], .14, .14, 5, GREEN if c1 != GREEN else GOLD, caps=False)
        m.ball((math.cos(a) * 3.45, math.sin(a) * 3.45, 5.75), .26, GOLD, B, 6, 4)
    for x in (-1, 1):
        for y in (-1, 1): m.beam((x * .5, y * .5, -.2), (x * .66, y * .66, 1.4), .05, .05, DARK)
    m.box((0, 0, -.7), (1.05, 1.05, 1), PLANK, top=1.15); m.box((0, 0, -.18), (1.35, 1.35, .16), WOOD2); m.ball((0, 0, .5), (.2, .2, .4), GLOW, L, 5, 3)


def dirigible(m):
    """Mira hacia -Y (avanza de frente)."""
    n, prof = 14, [(-7, 0), (-6.4, 1.1), (-4.6, 2.1), (-1.8, 2.7), (1.5, 2.6), (4.3, 1.8), (6.2, .8), (7, 0)]
    for a, b in zip(prof, prof[1:]):
        for i in range(n):
            q = [(math.cos((i + d) / n * math.tau) * r, y, math.sin((i + d) / n * math.tau) * r) for (y, r), d in ((a, 0), (a, 1), (b, 1), (b, 0))]
            if a[1] == 0: q = q[1:]
            if b[1] == 0: q = q[:3]
            mid = sum(map(V, q), V()) / len(q); m.add(q, [tuple(range(len(q)))], (RED, 0xF7F3EC)[i % 2], out=(mid.x, mid.y * .15, mid.z))
    for sx in (-1, 1):
        for i in range(6):
            for j in range(4): z = .85 - j * .42; x = math.sqrt(max(0, 2.74 ** 2 - z * z)) + .06; m.box((sx * x, -1.6 + i * .5, z), (.08, .5, .42), (SNOW, DARK)[(i + j) % 2], ry=0)
    for i in range(4): m.push(ry=i * math.pi / 2 + math.pi / 4); m.prism([(0, 0), (.14, 0), (.14, 2.4), (0, 2.4)], 4.6, 6.6, RED); m.box((.07, 6.7, 1.6), (.2, .3, 1.7), SNOW); m.pop()
    m.box((0, -.6, -3.1), (1.4, 3.6, 1), WOOD, top=1.15); m.box((0, -.6, -2.95), (1.62, 3, .4), GLOW, L); m.box((0, -2.45, -3), (1.1, .1, .5), GLOW, L); m.box((0, -.6, -3.65), (1, 3, .14), DARK)
    m.cyl((0, 1.2, -3.1), (0, 1.6, -3.1), .25, .15, 6, DARK); m.box((0, 1.65, -3.1), (.16, .06, 1.7), GOLD, ry=.5); m.box((0, 1.65, -3.1), (.16, .06, 1.7), GOLD, ry=2.07)


def sol(m):
    m.ball((0, 0, 0), 5, (0xFFD257, 0xFFC238, 0xFFDF80), L, 10, 7)
    for i in range(12): a = i / 12 * math.tau; d = V((math.cos(a), 0, math.sin(a))); m.cyl(d * 6.4, d * (9.6 if i % 2 == 0 else 8.4), 1, 0, 4, (0xFFB52E, 0xFFC94D), L)


def luna(m):
    n = 12; out = [(math.sin(t) * 5, math.cos(t) * 5) for t in [math.pi * i / n for i in range(n + 1)]]; inn = [(math.sin(t) * 2.6 - .0, math.cos(t) * 5) for t in [math.pi * i / n for i in range(n + 1)]]
    for i in range(n):
        a, b, c, d = out[i], out[i + 1], inn[i + 1], inn[i]; r = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
        for s1 in (-1, 1):
            e, f = r(a, d), r(b, c)
            for q, col in (((a, b, f, e), 0xF6F3DC), ((e, f, c, d), 0xE3E4D6)): ps = [(x, s1 * (.0 if (x, z) not in (e, f) else .8), z) for x, z in q]; m.add(ps, [(0, 1, 2, 3)], col, L, out=(0, s1, 0))


MODELS = [
    ('TunelHielo', tunel), ('PuenteTramo', puente), ('Rampa', rampa), ('ArcoLuces', arco_luces),
    ('Chalet', chalet), ('Gradas', gradas), ('Publico', publico), ('Boxes', boxes), ('Molino', molino), ('MolinoAspas', aspas),
    ('PinosFestivos', pinos), ('Cascada', cascada), ('Refugio', refugio), ('Llama', llama), ('Montana', montana), ('Cabana', cabana), ('Iglesia', iglesia),
    ('Nube', nube), ('NubeLigera', nube_ligera), ('GloboRojo', lambda m: globo(m, RED, 0xF7F3EC)), ('GloboVerde', lambda m: globo(m, GREEN, RED)), ('Dirigible', dirigible), ('Sol', sol), ('Luna', luna),
]


def material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o, p, a = (nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfPrincipled', 'ShaderNodeVertexColor')); a.layer_name = 'Color'
    nt.links.new(p.outputs[0], o.inputs[0]); nt.links.new(a.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .18 if 'Brillo' in name else .85
    if 'Luz' in name: nt.links.new(a.outputs['Color'], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 2
    m.use_backface_culling = True
    return m


def crear():
    sc = bpy.data.scenes.get('Entorno') or bpy.data.scenes.new('Entorno')
    for o in list(sc.objects): me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me) if isinstance(me, bpy.types.Mesh) and not me.users else None
    mats = [material(n) for n in MATS]; total = 0
    for i, (name, fn) in enumerate(MODELS):
        m = Model(name, i * 7 + 3); fn(m)
        me = bpy.data.meshes.new(name); me.from_pydata(m.v, [], m.f)
        used = sorted(set(m.m))
        for u in used: me.materials.append(mats[u])
        me.polygons.foreach_set('material_index', [used.index(x) for x in m.m]); me.update()
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = ca
        ground = name not in ('Nube', 'NubeLigera', 'GloboRojo', 'GloboVerde', 'Dirigible', 'Sol', 'Luna', 'MolinoAspas', 'Montana', 'TunelHielo', 'PuenteTramo')
        for p in me.polygons:
            k = 1 if m.m[p.index] == L else (.72 if p.normal.z < -.5 else 1)
            for li in p.loop_indices:
                z = me.vertices[me.loops[li].vertex_index].co.z; g = .8 + .2 * min(1, max(0, z / 1.4)) if ground and k and m.m[p.index] != L and p.normal.z < .7 else 1
                ca.data[li].color = [x * k * g for x in m.c[p.index]] + [1]
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
        t = sum(len(p.vertices) - 2 for p in me.polygons); total += t
        lo, hi = ([f(v.co[a] for v in me.vertices) for a in range(3)] for f in (min, max)); print(f'{name:14} {t:6} tris ', [round(hi[a] - lo[a], 1) for a in range(3)])
    print('total', total)
    return sc


def exportar(sc, ruta):
    """Se exporta con cada modelo en el origen; en la escena quedan repartidos para verlos."""
    for o in sc.objects: o.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_active_scene=True, use_visible=False, export_yup=True, export_apply=False, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_cameras=False, export_lights=False)


def repartir(sc):
    x = y = row = 0; w = 0
    for o in sc.objects:
        d = o.dimensions
        if o.name == 'Montana': o.location = (60, 130, 0); continue
        if x + d.x > 130: x, y, row = 0, y - row - 6, 0
        o.location = (x + d.x / 2, y, 0); x += d.x + 5; row = max(row, d.y + 4)
