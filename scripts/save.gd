extends Node

# ============================================================
# SAVE SYSTEM - Handles JSON save/load to user:// directory
# ============================================================

const SAVE_PATH = "user://save_data.json"

var default_data: Dictionary = {
	"gold": 0,
	"gems": 0,
	"damage": 10,
	"attack_speed": 1.0,
	"vip_active": false,
	"enemy_kills": 0,
	"current_enemy_hp_max": 50,
	"damage_upgrade_cost": 50,
	"speed_upgrade_cost": 75
}

func save_game(data: Dictionary) -> void:
	var file = FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if file == null:
		push_error("[Save] Cannot open save file for writing: " + str(FileAccess.get_open_error()))
		return
	file.store_string(JSON.stringify(data, "\t"))
	file.close()

func load_game() -> Dictionary:
	if not FileAccess.file_exists(SAVE_PATH):
		return default_data.duplicate(true)

	var file = FileAccess.open(SAVE_PATH, FileAccess.READ)
	if file == null:
		push_error("[Save] Cannot open save file for reading.")
		return default_data.duplicate(true)

	var content = file.get_as_text()
	file.close()

	var json = JSON.new()
	if json.parse(content) != OK:
		push_error("[Save] Failed to parse save data. Returning defaults.")
		return default_data.duplicate(true)

	var data: Dictionary = json.get_data()

	# Backfill any keys added after the save was written
	for key in default_data:
		if not data.has(key):
			data[key] = default_data[key]

	return data

func delete_save() -> void:
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.remove_absolute(SAVE_PATH)
