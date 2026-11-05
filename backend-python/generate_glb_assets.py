"""
Clean-room glTF 2.0 Binary (.glb) 3D Asset Generator for Simulador CCTV.
Generates lightweight, GPU-optimized multi-material .glb models from scratch
without any third-party proprietary geometry or textures.
"""
import json
import math
import struct
from pathlib import Path
from typing import List, Tuple, Dict, Any
import numpy as np


def make_box(
    size: Tuple[float, float, float],
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    sx, sy, sz = size[0] / 2.0, size[1] / 2.0, size[2] / 2.0
    cx, cy, cz = center
    faces = [
        # +Z front
        ([(-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)], (0, 0, 1)),
        # -Z back
        ([(sx, -sy, -sz), (-sx, -sy, -sz), (-sx, sy, -sz), (sx, sy, -sz)], (0, 0, -1)),
        # +X right
        ([(sx, -sy, sz), (sx, -sy, -sz), (sx, sy, -sz), (sx, sy, sz)], (1, 0, 0)),
        # -X left
        ([(-sx, -sy, -sz), (-sx, -sy, sz), (-sx, sy, sz), (-sx, sy, -sz)], (-1, 0, 0)),
        # +Y top
        ([(-sx, sy, sz), (sx, sy, sz), (sx, sy, -sz), (-sx, sy, -sz)], (0, 1, 0)),
        # -Y bottom
        ([(-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz)], (0, -1, 0)),
    ]
    positions = []
    normals = []
    indices = []
    for i, (verts, norm) in enumerate(faces):
        base = i * 4
        for vx, vy, vz in verts:
            positions.append((vx + cx, vy + cy, vz + cz))
            normals.append(norm)
        indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
    return (
        np.array(positions, dtype=np.float32),
        np.array(normals, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


def make_cylinder(
    radius_top: float,
    radius_bottom: float,
    height: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    segments: int = 16,
    axis: str = "y",
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    cx, cy, cz = center
    half_h = height / 2.0
    positions = []
    normals = []
    indices = []

    def orient(x: float, y: float, z: float) -> Tuple[float, float, float]:
        if axis == "x":
            return (y, x, z)
        if axis == "z":
            return (x, z, y)
        return (x, y, z)

    # Side ring
    for i in range(segments + 1):
        ang = (i / segments) * 2.0 * math.pi
        ca, sa = math.cos(ang), math.sin(ang)
        p_bot = orient(radius_bottom * ca, -half_h, radius_bottom * sa)
        p_top = orient(radius_top * ca, half_h, radius_top * sa)
        slope = (radius_bottom - radius_top) / max(height, 1e-5)
        nx, ny, nz = ca, slope, sa
        nlen = math.hypot(nx, ny, nz) or 1.0
        n_vec = orient(nx / nlen, ny / nlen, nz / nlen)
        positions.append((p_bot[0] + cx, p_bot[1] + cy, p_bot[2] + cz))
        normals.append(n_vec)
        positions.append((p_top[0] + cx, p_top[1] + cy, p_top[2] + cz))
        normals.append(n_vec)

    for i in range(segments):
        b = i * 2
        indices.extend([b, b + 2, b + 3, b, b + 3, b + 1])

    # Top cap
    if radius_top > 1e-4:
        top_center_idx = len(positions)
        tc = orient(0.0, half_h, 0.0)
        tn = orient(0.0, 1.0, 0.0)
        positions.append((tc[0] + cx, tc[1] + cy, tc[2] + cz))
        normals.append(tn)
        for i in range(segments + 1):
            ang = (i / segments) * 2.0 * math.pi
            pt = orient(radius_top * math.cos(ang), half_h, radius_top * math.sin(ang))
            positions.append((pt[0] + cx, pt[1] + cy, pt[2] + cz))
            normals.append(tn)
        for i in range(segments):
            indices.extend([top_center_idx, top_center_idx + 1 + i + 1, top_center_idx + 1 + i])

    # Bottom cap
    if radius_bottom > 1e-4:
        bot_center_idx = len(positions)
        bc = orient(0.0, -half_h, 0.0)
        bn = orient(0.0, -1.0, 0.0)
        positions.append((bc[0] + cx, bc[1] + cy, bc[2] + cz))
        normals.append(bn)
        for i in range(segments + 1):
            ang = (i / segments) * 2.0 * math.pi
            pb = orient(radius_bottom * math.cos(ang), -half_h, radius_bottom * math.sin(ang))
            positions.append((pb[0] + cx, pb[1] + cy, pb[2] + cz))
            normals.append(bn)
        for i in range(segments):
            indices.extend([bot_center_idx, bot_center_idx + 1 + i, bot_center_idx + 1 + i + 1])

    return (
        np.array(positions, dtype=np.float32),
        np.array(normals, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


def make_uv_sphere(
    radius: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rings: int = 12,
    sectors: int = 16,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    cx, cy, cz = center
    positions = []
    normals = []
    indices = []
    for r in range(rings + 1):
        phi = math.pi * r / rings
        y = math.cos(phi)
        sin_phi = math.sin(phi)
        for s in range(sectors + 1):
            theta = 2.0 * math.pi * s / sectors
            x = sin_phi * math.cos(theta)
            z = sin_phi * math.sin(theta)
            positions.append((cx + radius * x, cy + radius * y, cz + radius * z))
            normals.append((x, y, z))
    for r in range(rings):
        for s in range(sectors):
            first = r * (sectors + 1) + s
            second = first + sectors + 1
            indices.extend([first, second, first + 1, second, second + 1, first + 1])
    return (
        np.array(positions, dtype=np.float32),
        np.array(normals, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


class GlbBuilder:
    """Builder for binary glTF 2.0 (.glb) assets."""

    def __init__(self, asset_name: str):
        self.asset_name = asset_name
        self.materials: List[Dict[str, Any]] = []
        self.primitives_data: List[Tuple[np.ndarray, np.ndarray, np.ndarray, int]] = []

    def add_material(
        self,
        name: str,
        rgba: Tuple[float, float, float, float],
        metallic: float = 0.1,
        roughness: float = 0.7,
    ) -> int:
        mat: Dict[str, Any] = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": list(rgba),
                "metallicFactor": metallic,
                "roughnessFactor": roughness,
            },
        }
        if rgba[3] < 1.0:
            mat["alphaMode"] = "BLEND"
            mat["doubleSided"] = True
        idx = len(self.materials)
        self.materials.append(mat)
        return idx

    def add_mesh_part(
        self,
        geom: Tuple[np.ndarray, np.ndarray, np.ndarray],
        material_idx: int,
    ) -> None:
        self.primitives_data.append((geom[0], geom[1], geom[2], material_idx))

    def save(self, out_path: Path) -> None:
        bin_chunks = bytearray()
        buffer_views = []
        accessors = []
        gltf_primitives = []

        def align4(buf: bytearray) -> None:
            rem = len(buf) % 4
            if rem:
                buf.extend(b"\x00" * (4 - rem))

        for pos, norm, idx, mat_idx in self.primitives_data:
            # Indices
            align4(bin_chunks)
            idx_bytes = idx.tobytes()
            idx_offset = len(bin_chunks)
            bin_chunks.extend(idx_bytes)
            bv_idx = len(buffer_views)
            buffer_views.append(
                {
                    "buffer": 0,
                    "byteOffset": idx_offset,
                    "byteLength": len(idx_bytes),
                    "target": 34963,  # ELEMENT_ARRAY_BUFFER
                }
            )
            acc_idx = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_idx,
                    "componentType": 5123,  # UNSIGNED_SHORT
                    "count": int(len(idx)),
                    "type": "SCALAR",
                    "min": [int(idx.min())],
                    "max": [int(idx.max())],
                }
            )

            # Positions
            align4(bin_chunks)
            pos_bytes = pos.tobytes()
            pos_offset = len(bin_chunks)
            bin_chunks.extend(pos_bytes)
            bv_pos = len(buffer_views)
            buffer_views.append(
                {
                    "buffer": 0,
                    "byteOffset": pos_offset,
                    "byteLength": len(pos_bytes),
                    "target": 34962,  # ARRAY_BUFFER
                }
            )
            acc_pos = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_pos,
                    "componentType": 5126,  # FLOAT
                    "count": int(len(pos)),
                    "type": "VEC3",
                    "min": [float(v) for v in pos.min(axis=0)],
                    "max": [float(v) for v in pos.max(axis=0)],
                }
            )

            # Normals
            align4(bin_chunks)
            norm_bytes = norm.tobytes()
            norm_offset = len(bin_chunks)
            bin_chunks.extend(norm_bytes)
            bv_norm = len(buffer_views)
            buffer_views.append(
                {
                    "buffer": 0,
                    "byteOffset": norm_offset,
                    "byteLength": len(norm_bytes),
                    "target": 34962,
                }
            )
            acc_norm = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_norm,
                    "componentType": 5126,
                    "count": int(len(norm)),
                    "type": "VEC3",
                }
            )

            gltf_primitives.append(
                {
                    "attributes": {"POSITION": acc_pos, "NORMAL": acc_norm},
                    "indices": acc_idx,
                    "material": mat_idx,
                }
            )

        align4(bin_chunks)
        gltf_doc = {
            "asset": {"version": "2.0", "generator": "SimuladorCCTV-CleanRoom-GLB"},
            "scene": 0,
            "scenes": [{"name": self.asset_name, "nodes": [0]}],
            "nodes": [{"name": self.asset_name, "mesh": 0}],
            "meshes": [{"name": self.asset_name, "primitives": gltf_primitives}],
            "materials": self.materials,
            "buffers": [{"byteLength": len(bin_chunks)}],
            "bufferViews": buffer_views,
            "accessors": accessors,
        }

        json_bytes = json.dumps(gltf_doc, separators=(",", ":")).encode("utf-8")
        json_pad = (4 - (len(json_bytes) % 4)) % 4
        json_chunk = json_bytes + (b" " * json_pad)

        total_length = 12 + 8 + len(json_chunk) + 8 + len(bin_chunks)
        header = struct.pack("<III", 0x46546C67, 2, total_length)
        chunk0 = struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
        chunk1 = struct.pack("<II", len(bin_chunks), 0x004E4942) + bytes(bin_chunks)

        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(header + chunk0 + chunk1)


def build_all_models(output_dir: Path) -> List[str]:
    created = []

    # 1. Person target (facing +X so rotation=0 aligns with 2D heading arrow!)
    b = GlbBuilder("person")
    m_skin = b.add_material("skin", (0.95, 0.76, 0.62, 1.0), 0.05, 0.8)
    m_jacket = b.add_material("jacket", (0.16, 0.38, 0.78, 1.0), 0.1, 0.7)
    m_pants = b.add_material("pants", (0.18, 0.20, 0.26, 1.0), 0.05, 0.85)
    m_shoes = b.add_material("shoes", (0.10, 0.10, 0.12, 1.0), 0.2, 0.6)
    m_visor = b.add_material("glasses", (0.08, 0.08, 0.10, 1.0), 0.6, 0.2)
    m_badge = b.add_material("id_badge", (0.95, 0.95, 0.98, 1.0), 0.1, 0.4)
    # Shoes & Legs
    b.add_mesh_part(make_box((0.22, 0.10, 0.11), (0.03, 0.05, -0.10)), m_shoes)
    b.add_mesh_part(make_box((0.22, 0.10, 0.11), (0.03, 0.05, 0.10)), m_shoes)
    b.add_mesh_part(make_cylinder(0.065, 0.055, 0.72, (0.0, 0.46, -0.10), 12), m_pants)
    b.add_mesh_part(make_cylinder(0.065, 0.055, 0.72, (0.0, 0.46, 0.10), 12), m_pants)
    # Torso & Arms
    b.add_mesh_part(make_box((0.26, 0.60, 0.40), (0.0, 1.12, 0.0)), m_jacket)
    b.add_mesh_part(make_cylinder(0.05, 0.042, 0.54, (0.0, 1.10, -0.25), 10), m_jacket)
    b.add_mesh_part(make_cylinder(0.05, 0.042, 0.54, (0.0, 1.10, 0.25), 10), m_jacket)
    # High-contrast chest badge & glasses (helps DORI visual verification in 3D POV!)
    b.add_mesh_part(make_box((0.02, 0.09, 0.07), (0.135, 1.24, 0.09)), m_badge)
    b.add_mesh_part(make_uv_sphere(0.125, (0.0, 1.58, 0.0), 12, 16), m_skin)
    b.add_mesh_part(make_box((0.05, 0.045, 0.18), (0.11, 1.60, 0.0)), m_visor)
    b.save(output_dir / "person.glb")
    created.append("person.glb")

    # 2. Vehicle Sedan (length along X = 4.5m, width along Z = 1.8m, height Y = 1.42m)
    b = GlbBuilder("vehicle_sedan")
    m_body = b.add_material("car_paint", (0.78, 0.14, 0.16, 1.0), 0.55, 0.3)
    m_glass = b.add_material("car_glass", (0.15, 0.22, 0.30, 0.75), 0.8, 0.15)
    m_tire = b.add_material("tire", (0.12, 0.12, 0.13, 1.0), 0.1, 0.85)
    m_plate = b.add_material("plate", (0.96, 0.96, 0.88, 1.0), 0.2, 0.4)
    m_light = b.add_material("headlight", (0.98, 0.95, 0.75, 1.0), 0.3, 0.2)
    b.add_mesh_part(make_box((4.40, 0.55, 1.76), (0.0, 0.52, 0.0)), m_body)
    b.add_mesh_part(make_box((2.20, 0.52, 1.56), (-0.15, 1.04, 0.0)), m_body)
    b.add_mesh_part(make_box((2.26, 0.42, 1.58), (-0.15, 1.04, 0.0)), m_glass)
    for wx in (-1.35, 1.35):
        for wz in (-0.84, 0.84):
            b.add_mesh_part(make_cylinder(0.32, 0.32, 0.22, (wx, 0.32, wz), 16, axis="z"), m_tire)
    # License plates & headlights
    b.add_mesh_part(make_box((0.03, 0.14, 0.52), (2.21, 0.42, 0.0)), m_plate)
    b.add_mesh_part(make_box((0.03, 0.14, 0.52), (-2.21, 0.42, 0.0)), m_plate)
    b.add_mesh_part(make_box((0.04, 0.14, 0.30), (2.20, 0.62, -0.62)), m_light)
    b.add_mesh_part(make_box((0.04, 0.14, 0.30), (2.20, 0.62, 0.62)), m_light)
    b.save(output_dir / "vehicle_sedan.glb")
    created.append("vehicle_sedan.glb")

    # 3. Vehicle Van / SUV (4.8m x 1.95m x 1.85m)
    b = GlbBuilder("vehicle_van")
    m_van = b.add_material("van_paint", (0.18, 0.22, 0.28, 1.0), 0.45, 0.35)
    m_glass = b.add_material("van_glass", (0.18, 0.26, 0.35, 0.75), 0.8, 0.15)
    m_tire = b.add_material("van_tire", (0.10, 0.10, 0.12, 1.0), 0.1, 0.85)
    m_plate = b.add_material("van_plate", (0.95, 0.90, 0.20, 1.0), 0.2, 0.4)
    b.add_mesh_part(make_box((4.72, 0.70, 1.90), (0.0, 0.62, 0.0)), m_van)
    b.add_mesh_part(make_box((3.50, 0.78, 1.82), (-0.35, 1.35, 0.0)), m_van)
    b.add_mesh_part(make_box((3.54, 0.52, 1.85), (-0.35, 1.40, 0.0)), m_glass)
    for wx in (-1.50, 1.50):
        for wz in (-0.90, 0.90):
            b.add_mesh_part(make_cylinder(0.36, 0.36, 0.25, (wx, 0.36, wz), 16, axis="z"), m_tire)
    b.add_mesh_part(make_box((0.03, 0.16, 0.54), (2.37, 0.46, 0.0)), m_plate)
    b.add_mesh_part(make_box((0.03, 0.16, 0.54), (-2.37, 0.46, 0.0)), m_plate)
    b.save(output_dir / "vehicle_van.glb")
    created.append("vehicle_van.glb")

    # 4. Office Desk Workstation (1.4m x 0.8m x 1.15m)
    b = GlbBuilder("desk_workstation")
    m_wood = b.add_material("wood", (0.68, 0.46, 0.26, 1.0), 0.08, 0.65)
    m_metal = b.add_material("steel", (0.30, 0.32, 0.35, 1.0), 0.7, 0.35)
    m_screen = b.add_material("monitor", (0.08, 0.12, 0.18, 1.0), 0.5, 0.25)
    b.add_mesh_part(make_box((0.80, 0.05, 1.40), (0.0, 0.74, 0.0)), m_wood)
    for lx in (-0.34, 0.34):
        for lz in (-0.64, 0.64):
            b.add_mesh_part(make_box((0.05, 0.72, 0.05), (lx, 0.36, lz)), m_metal)
    b.add_mesh_part(make_box((0.04, 0.34, 0.58), (-0.20, 0.98, 0.0)), m_screen)
    b.add_mesh_part(make_box((0.12, 0.10, 0.08), (-0.22, 0.80, 0.0)), m_metal)
    b.save(output_dir / "desk_workstation.glb")
    created.append("desk_workstation.glb")

    # 5. Telecom / NVR Server Rack (0.8m x 1.0m x 2.0m)
    b = GlbBuilder("server_rack")
    m_rack = b.add_material("rack_body", (0.14, 0.15, 0.18, 1.0), 0.6, 0.45)
    m_panel = b.add_material("rack_front", (0.22, 0.25, 0.30, 1.0), 0.5, 0.4)
    m_led = b.add_material("status_led", (0.10, 0.90, 0.45, 1.0), 0.1, 0.2)
    b.add_mesh_part(make_box((0.96, 1.98, 0.78), (0.0, 0.99, 0.0)), m_rack)
    for row_y in (0.4, 0.75, 1.1, 1.45, 1.75):
        b.add_mesh_part(make_box((0.03, 0.22, 0.68), (0.48, row_y, 0.0)), m_panel)
        b.add_mesh_part(make_box((0.04, 0.03, 0.12), (0.49, row_y + 0.05, 0.22)), m_led)
    b.save(output_dir / "server_rack.glb")
    created.append("server_rack.glb")

    # 6. Security Turnstile (1.4m x 1.0m x 1.02m)
    b = GlbBuilder("turnstile")
    m_steel = b.add_material("brushed_steel", (0.72, 0.75, 0.79, 1.0), 0.8, 0.28)
    m_gate = b.add_material("acrylic_gate", (0.10, 0.65, 0.95, 0.65), 0.3, 0.15)
    b.add_mesh_part(make_box((1.35, 1.00, 0.22), (0.0, 0.50, -0.38)), m_steel)
    b.add_mesh_part(make_box((1.35, 1.00, 0.22), (0.0, 0.50, 0.38)), m_steel)
    b.add_mesh_part(make_box((0.04, 0.76, 0.48), (0.0, 0.48, 0.0)), m_gate)
    b.save(output_dir / "turnstile.glb")
    created.append("turnstile.glb")

    # 7. Exterior Tree Foliage (2.2m x 2.2m x 3.5m)
    b = GlbBuilder("tree_foliage")
    m_bark = b.add_material("bark", (0.42, 0.27, 0.14, 1.0), 0.05, 0.9)
    m_leaf = b.add_material("leaves", (0.18, 0.54, 0.24, 1.0), 0.05, 0.8)
    b.add_mesh_part(make_cylinder(0.16, 0.24, 1.50, (0.0, 0.75, 0.0), 12), m_bark)
    b.add_mesh_part(make_uv_sphere(1.05, (0.0, 2.25, 0.0), 12, 16), m_leaf)
    b.add_mesh_part(make_uv_sphere(0.75, (0.0, 3.05, 0.0), 10, 14), m_leaf)
    b.save(output_dir / "tree_foliage.glb")
    created.append("tree_foliage.glb")

    # 8. Architectural Door (0.95m x 0.15m x 2.1m)
    b = GlbBuilder("door_frame")
    m_frame = b.add_material("door_frame", (0.35, 0.22, 0.12, 1.0), 0.1, 0.7)
    m_leaf_d = b.add_material("door_panel", (0.58, 0.38, 0.20, 1.0), 0.1, 0.65)
    m_handle = b.add_material("brass", (0.85, 0.72, 0.25, 1.0), 0.85, 0.25)
    b.add_mesh_part(make_box((0.14, 2.10, 0.95), (0.0, 1.05, 0.0)), m_frame)
    b.add_mesh_part(make_box((0.08, 2.02, 0.85), (0.0, 1.01, 0.0)), m_leaf_d)
    b.add_mesh_part(make_box((0.16, 0.04, 0.12), (0.0, 1.00, 0.32)), m_handle)
    b.save(output_dir / "door_frame.glb")
    created.append("door_frame.glb")

    # 9. CCTV Camera Housing Unit (centered at origin pointing along +X)
    b = GlbBuilder("camera_unit")
    m_housing = b.add_material("housing_white", (0.94, 0.95, 0.97, 1.0), 0.3, 0.4)
    m_lens_ring = b.add_material("lens_black", (0.08, 0.09, 0.11, 1.0), 0.7, 0.2)
    m_ir = b.add_material("ir_accent", (0.85, 0.15, 0.18, 1.0), 0.4, 0.3)
    b.add_mesh_part(make_box((0.16, 0.08, 0.08), (-0.14, 0.0, 0.0)), m_housing)
    b.add_mesh_part(make_box((0.26, 0.13, 0.13), (0.02, 0.0, 0.0)), m_housing)
    b.add_mesh_part(make_cylinder(0.055, 0.055, 0.06, (0.16, 0.0, 0.0), 16, axis="x"), m_lens_ring)
    b.add_mesh_part(make_box((0.28, 0.02, 0.15), (0.03, 0.075, 0.0)), m_housing)
    b.add_mesh_part(make_uv_sphere(0.018, (0.18, 0.04, 0.0), 8, 8), m_ir)
    b.save(output_dir / "camera_unit.glb")
    created.append("camera_unit.glb")

    return created


if __name__ == "__main__":
    target = Path(__file__).resolve().parent.parent / "frontend" / "public" / "models"
    files = build_all_models(target)
    print(f"Generated {len(files)} .glb models in {target}: {files}")
