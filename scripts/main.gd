extends Node

# ============================================================
# MAIN GAME CONTROLLER
# Core idle-RPG loop: Attack → Kill → Earn Gold → Upgrade
# ============================================================

@onready var game_timer:    Timer = $GameTimer
@onready var ui                   = $CanvasLayer   # ui.gd (duck-typed)
@onready var save_system          = $SaveSystem    # save.gd
@onready var billing              = $BillingSystem # billing.gd

# ============================================================
# GAME STATE
# ============================================================

var gold:   int   = 0
var gems:   int   = 0
var damage: int   = 10
var attack_speed: float = 1.0
var vip_active:   bool  = false
var enemy_kills:  int   = 0

var enemy_hp:     int    = 50
var enemy_max_hp: int    = 50
var enemy_name:   String = "Slime"

var damage_upgrade_cost: int = 50
var speed_upgrade_cost:  int = 75

var _attack_elapsed: float = 0.0

# ============================================================
# CONSTANTS
# ============================================================

const ENEMY_NAMES: Array        = ["Slime", "Goblin", "Orc", "Troll", "Dragon", "Demon Lord"]
const VIP_GOLD_MULT:  float     = 1.5   # +50% gold per kill
const VIP_SPEED_MULT: float     = 1.2   # +20% effective attack speed
const COST_SCALE:     float     = 1.5   # upgrade cost multiplier
const MAX_SPEED:      float     = 10.0  # attack speed cap

# ============================================================
# LIFECYCLE
# ============================================================

func _ready() -> void:
	_load_game()
	_spawn_enemy()
	_update_all_ui()
	billing.purchase_completed.connect(_on_purchase_completed)

func _process(delta: float) -> void:
	_tick_attack(delta)

# ============================================================
# AUTO ATTACK
# ============================================================

func _tick_attack(delta: float) -> void:
	_attack_elapsed += delta
	var effective_speed: float = attack_speed * (VIP_SPEED_MULT if vip_active else 1.0)
	var interval: float = 1.0 / effective_speed

	if _attack_elapsed >= interval:
		_attack_elapsed = 0.0
		_do_attack()

func _do_attack() -> void:
	enemy_hp -= damage
	if enemy_hp <= 0:
		enemy_hp = 0
	ui.update_enemy(enemy_name, enemy_hp, enemy_max_hp)
	if enemy_hp <= 0:
		_on_enemy_killed()

# ============================================================
# ENEMY SYSTEM
# ============================================================

func _on_enemy_killed() -> void:
	enemy_kills += 1

	var base_gold: int  = max(1, int(enemy_max_hp * 0.2))
	var earned: int     = int(base_gold * (VIP_GOLD_MULT if vip_active else 1.0))
	gold += earned
	ui.show_status("+%s Gold!" % _fmt(earned))

	# Scale HP: +10% per kill, minimum +1 so it always grows
	enemy_max_hp = int(enemy_max_hp * 1.1) + 1

	_spawn_enemy()
	_update_all_ui()

	if enemy_kills % 10 == 0:
		_save_game()

func _spawn_enemy() -> void:
	enemy_hp   = enemy_max_hp
	var idx: int = clamp(enemy_kills / 10, 0, ENEMY_NAMES.size() - 1)
	enemy_name = ENEMY_NAMES[idx]
	ui.update_enemy(enemy_name, enemy_hp, enemy_max_hp)

# ============================================================
# UPGRADE SYSTEM
# ============================================================

func upgrade_damage() -> void:
	if gold < damage_upgrade_cost:
		ui.show_status("Not enough gold!")
		return
	gold -= damage_upgrade_cost
	damage = int(damage * 1.25) + 2
	damage_upgrade_cost = int(damage_upgrade_cost * COST_SCALE)
	ui.show_status("DMG -> %d!" % damage)
	_update_all_ui()
	_save_game()

func upgrade_speed() -> void:
	if gold < speed_upgrade_cost:
		ui.show_status("Not enough gold!")
		return
	if attack_speed >= MAX_SPEED:
		ui.show_status("Speed maxed!")
		return
	gold -= speed_upgrade_cost
	attack_speed = minf(attack_speed + 0.25, MAX_SPEED)
	speed_upgrade_cost = int(speed_upgrade_cost * COST_SCALE)
	ui.show_status("SPD -> %.2f/s!" % attack_speed)
	_update_all_ui()
	_save_game()

# ============================================================
# SHOP
# ============================================================

func open_gems_shop() -> void:
	ui.show_gems_shop()

func purchase_vip() -> void:
	if vip_active:
		ui.show_status("VIP already active!")
		return
	billing.purchase_vip_subscription()

func buy_gems_package(product_id: String) -> void:
	billing.purchase_gems(product_id)

# ============================================================
# BILLING CALLBACK
# ============================================================

func _on_purchase_completed(product_id: String, success: bool) -> void:
	if not success:
		ui.show_status("Purchase failed.")
		return

	if product_id == billing.VIP_MONTHLY:
		vip_active = true
		ui.show_status("VIP Active! +50% Gold & Speed!")
		_update_all_ui()
		_save_game()
		return

	var gem_amount: int = billing.get_gem_amount(product_id)
	if gem_amount > 0:
		gems += gem_amount
		ui.show_status("+%d Gems!" % gem_amount)
		_update_all_ui()
		_save_game()

# ============================================================
# IDLE TIMER TICK (reserved for offline progress)
# ============================================================

func _on_game_timer_timeout() -> void:
	pass  # Attack runs in _process; use this for passive/offline income later

# ============================================================
# UI REFRESH
# ============================================================

func _update_all_ui() -> void:
	ui.update_currency(gold, gems)
	ui.update_enemy(enemy_name, enemy_hp, enemy_max_hp)
	ui.update_stats(damage, attack_speed, vip_active)
	ui.update_upgrade_buttons(damage_upgrade_cost, speed_upgrade_cost, gold)

# ============================================================
# SAVE / LOAD
# ============================================================

func _save_game() -> void:
	save_system.save_game({
		"gold":                   gold,
		"gems":                   gems,
		"damage":                 damage,
		"attack_speed":           attack_speed,
		"vip_active":             vip_active,
		"enemy_kills":            enemy_kills,
		"current_enemy_hp_max":   enemy_max_hp,
		"damage_upgrade_cost":    damage_upgrade_cost,
		"speed_upgrade_cost":     speed_upgrade_cost
	})

func _load_game() -> void:
	var d: Dictionary = save_system.load_game()
	gold                 = d.get("gold",                 0)
	gems                 = d.get("gems",                 0)
	damage               = d.get("damage",               10)
	attack_speed         = d.get("attack_speed",         1.0)
	vip_active           = d.get("vip_active",           false)
	enemy_kills          = d.get("enemy_kills",          0)
	enemy_max_hp         = d.get("current_enemy_hp_max", 50)
	damage_upgrade_cost  = d.get("damage_upgrade_cost",  50)
	speed_upgrade_cost   = d.get("speed_upgrade_cost",   75)

# ============================================================
# HELPERS
# ============================================================

func _fmt(n: int) -> String:
	if n >= 1_000_000: return "%.1fM" % (n / 1_000_000.0)
	if n >= 1_000:     return "%.1fK" % (n / 1_000.0)
	return str(n)
