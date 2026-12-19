#!/usr/bin/env python3
# Turns a baked point cloud (.ply, y up, metres) into a .usdz for iPhone Quick Look.
# Quick Look cannot draw points, so every point becomes a small tetrahedron
# whose colour comes from one pixel of a texture.
#
# usage: python3 make_usdz.py in.ply out.usdz [points] [yaw_deg] [roll_deg]
# needs: pip install usd-core numpy pillow plyfile

import math
import os
import sys
import tempfile

import numpy as np
from PIL import Image
from plyfile import PlyData
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils, Vt


def load_cloud(path):
    vertex = PlyData.read(path)["vertex"]
    points = np.stack([vertex["x"], vertex["y"], vertex["z"]], axis=1).astype(np.float64)
    colours = np.stack([vertex["red"], vertex["green"], vertex["blue"]], axis=1).astype(np.uint8)
    return points, colours


def turn(points, yaw_deg, roll_deg):
    # same order as the web pages: rotation.order = "YXZ", roll about x, then yaw about y
    roll = math.radians(roll_deg)
    yaw = math.radians(yaw_deg)
    rotate_x = np.array([[1, 0, 0], [0, math.cos(roll), -math.sin(roll)], [0, math.sin(roll), math.cos(roll)]])
    rotate_y = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
    return points @ (rotate_y @ rotate_x).T


def stand_on_floor(points):
    low = points.min(axis=0)
    high = points.max(axis=0)
    centre = (low + high) / 2
    return points - np.array([centre[0], low[1], centre[2]])


def make_tetrahedra(points, edge):
    corners = np.array([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], dtype=np.float64)
    corners *= edge / (2 * math.sqrt(2))
    vertices = (points[:, None, :] + corners[None, :, :]).reshape(-1, 3)
    faces = np.array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]])
    first = np.arange(len(points)) * 4
    indices = (first[:, None, None] + faces[None, :, :]).reshape(-1)
    return vertices, indices


def make_texture(colours, path):
    side = math.ceil(math.sqrt(len(colours)))
    pixels = np.zeros((side * side, 3), dtype=np.uint8)
    pixels[: len(colours)] = colours
    Image.fromarray(pixels.reshape(side, side, 3)).save(path)
    index = np.arange(len(colours))
    u = (index % side + 0.5) / side
    v = 1.0 - (index // side + 0.5) / side
    return np.stack([u, v], axis=1)


def write_usd(path, vertices, indices, uvs, texture_name):
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/Cloud")
    stage.SetDefaultPrim(root.GetPrim())

    mesh = UsdGeom.Mesh.Define(stage, "/Cloud/Points")
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(vertices.astype(np.float32)))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(indices) // 3, 3, dtype=np.int32)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(indices.astype(np.int32)))
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    low = vertices.min(axis=0)
    high = vertices.max(axis=0)
    mesh.CreateExtentAttr([Gf.Vec3f(*low.tolist()), Gf.Vec3f(*high.tolist())])
    st = UsdGeom.PrimvarsAPI(mesh).CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
    st.Set(Vt.Vec2fArray.FromNumpy(uvs.astype(np.float32)))

    material = UsdShade.Material.Define(stage, "/Cloud/Colour")
    surface = UsdShade.Shader.Define(stage, "/Cloud/Colour/Surface")
    surface.CreateIdAttr("UsdPreviewSurface")
    surface.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0, 0, 0))
    surface.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(1.0)
    surface.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)

    reader = UsdShade.Shader.Define(stage, "/Cloud/Colour/StReader")
    reader.CreateIdAttr("UsdPrimvarReader_float2")
    reader.CreateInput("varname", Sdf.ValueTypeNames.Token).Set("st")

    texture = UsdShade.Shader.Define(stage, "/Cloud/Colour/Texture")
    texture.CreateIdAttr("UsdUVTexture")
    texture.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(texture_name)
    texture.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(reader.ConnectableAPI(), "result")
    texture.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set("sRGB")
    texture.CreateOutput("rgb", Sdf.ValueTypeNames.Float3)

    # the scan already holds the light it was recorded with, so the colour goes in as emission
    surface.CreateInput("emissiveColor", Sdf.ValueTypeNames.Color3f).ConnectToSource(texture.ConnectableAPI(), "rgb")
    material.CreateSurfaceOutput().ConnectToSource(surface.ConnectableAPI(), "surface")
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(material)
    stage.GetRootLayer().Save()


def main():
    source, target = sys.argv[1], sys.argv[2]
    count = int(sys.argv[3]) if len(sys.argv) > 3 else 100000
    yaw = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
    roll = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0

    points, colours = load_cloud(source)
    if len(points) > count:
        keep = np.random.default_rng(0).choice(len(points), count, replace=False)
        points, colours = points[keep], colours[keep]
    points = stand_on_floor(turn(points, yaw, roll))
    size = points.max(axis=0) - points.min(axis=0)
    edge = max(size[0], size[2]) * 0.006

    vertices, indices = make_tetrahedra(points, edge)
    with tempfile.TemporaryDirectory() as folder:
        texture_name = "colours.png"
        uvs = np.repeat(make_texture(colours, os.path.join(folder, texture_name)), 4, axis=0)
        usd_path = os.path.join(folder, "cloud.usdc")
        write_usd(usd_path, vertices, indices, uvs, texture_name)
        cwd = os.getcwd()
        os.chdir(folder)
        UsdUtils.CreateNewARKitUsdzPackage("cloud.usdc", os.path.join(cwd, target) if not os.path.isabs(target) else target)
        os.chdir(cwd)
    print(f"{target}: {len(points)} points, {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f} m, edge {edge * 100:.1f} cm")


if __name__ == "__main__":
    main()
