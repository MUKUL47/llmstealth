# Godot 4.4+ post-import script for forge scenes and props (hand-written; tools/make-kits.mjs leaves it alone).
# Import dock > the .glb > Scene > Import Script: this file. Needs "Import extras as metadata" (glTF importer,
# Godot 4.4+), which puts each node's and material's glTF extras in get_meta("extras").
#
#  - Vertex colour as albedo on every StandardMaterial3D: forge bakes base colour and shading into COLOR_0
#    (merged scene cells use white vc-* materials), so a material that ignores COLOR_0 renders flat white.
#  - Shadows only where forge says: a light casts when its extras.forge.shadow is set, a mesh stops casting when
#    the nearest node up its tree has extras.forge.castShadow = false (glTF has no shadow flags of its own).
#  - Characters: custom_aabb from extras.forge.bounds (the box the loop moves the skinned body through), so a
#    walking guard is not culled at its bind-pose bounds.
#  - Cut-away: nodes with extras.forge.cutFor join the group "forge_cut" and keep the rooms in meta "forge_cut_for";
#    hide them while one of those rooms is in focus.
@tool
extends EditorScenePostImport


func _post_import(scene: Node) -> Object:
	_visit(scene, true)
	return scene


func _forge(n: Object) -> Dictionary:
	if not n.has_meta("extras"):
		return {}
	var e = n.get_meta("extras")
	if typeof(e) != TYPE_DICTIONARY:
		return {}
	var f = e.get("forge", {})
	return f if typeof(f) == TYPE_DICTIONARY else {}


func _visit(n: Node, casts: bool) -> void:
	var f := _forge(n)
	if f.has("castShadow"):
		casts = bool(f["castShadow"])
	if f.has("cutFor"):
		n.add_to_group("forge_cut", true)
		n.set_meta("forge_cut_for", f["cutFor"])
	if n is Light3D:
		n.shadow_enabled = bool(f.get("shadow", false))
	if n is MeshInstance3D:
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if casts else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var b = f.get("bounds", null)
		if typeof(b) == TYPE_DICTIONARY and b.has("min") and b.has("max"):
			var lo := Vector3(b["min"][0], b["min"][1], b["min"][2])
			var hi := Vector3(b["max"][0], b["max"][1], b["max"][2])
			n.custom_aabb = AABB(lo, hi - lo)
		if n.mesh:
			for s in n.mesh.get_surface_count():
				var m = n.mesh.surface_get_material(s)
				if m is StandardMaterial3D:
					m.vertex_color_use_as_albedo = true
	for c in n.get_children():
		_visit(c, casts)
