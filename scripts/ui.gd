extends CanvasLayer

# ============================================================
# UI CONTROLLER
# Attached to the CanvasLayer node.
# All methods are called by main.gd — no game logic lives here.
# ============================================================

# ---------- Node references ----------
@onready var gold_label:     Label       = $UI/MainLayout/ContentVBox/TopBar/GoldLabel
@onready var gems_label:     Label       = $UI/MainLayout/ContentVBox/TopBar/GemsLabel
@onready var vip_badge:      Label       = $UI/MainLayout/ContentVBox/TopBar/VIPBadge

@onready var enemy_name_lbl: Label       = $UI/MainLayout/ContentVBox/EnemySection/EnemyNameLabel
@onready var enemy_hp_bar:   ProgressBar = $UI/MainLayout/ContentVBox/EnemySection/EnemyHPBar
@onready var enemy_hp_lbl:   Label       = $UI/MainLayout/ContentVBox/EnemySection/EnemyHPLabel

@onready var damage_lbl:     Label       = $UI/MainLayout/ContentVBox/StatsSection/DamageLabel
@onready var speed_lbl:      Label       = $UI/MainLayout/ContentVBox/StatsSection/SpeedLabel

@onready var upgrade_dmg_btn:   Button   = $UI/MainLayout/ContentVBox/UpgradeSection/UpgradeDamageBtn
@onready var upgrade_spd_btn:   Button   = $UI/MainLayout/ContentVBox/UpgradeSection/UpgradeSpeedBtn

@onready var buy_gems_btn:   Button      = $UI/MainLayout/ContentVBox/ShopSection/BuyGemsBtn
@onready var buy_vip_btn:    Button      = $UI/MainLayout/ContentVBox/ShopSection/BuyVIPBtn

@onready var status_label:   Label       = $UI/MainLayout/ContentVBox/StatusLabel

@onready var gems_popup:     Panel       = $UI/GemsShopPopup
@onready var gems_100_btn:   Button      = $UI/GemsShopPopup/VBox/Gems100Btn
@onready var gems_500_btn:   Button      = $UI/GemsShopPopup/VBox/Gems500Btn
@onready var gems_1200_btn:  Button      = $UI/GemsShopPopup/VBox/Gems1200Btn

# Reference to main game node (parent of CanvasLayer)
var game: Node

func _ready() -> void:
	game = get_parent()

# ============================================================
# UPDATE FUNCTIONS — called by main.gd
# ============================================================

func update_currency(gold: int, gems: int) -> void:
	gold_label.text = "Gold: " + _fmt(gold)
	gems_label.text = "Gems: " + str(gems)

func update_enemy(name: String, hp: int, max_hp: int) -> void:
	enemy_name_lbl.text = name
	enemy_hp_bar.max_value = max_hp
	enemy_hp_bar.value    = hp
	enemy_hp_lbl.text     = "%s / %s" % [_fmt(hp), _fmt(max_hp)]

func update_stats(dmg: int, spd: float, vip: bool) -> void:
	damage_lbl.text = "DMG: %d" % dmg
	speed_lbl.text  = "SPD: %.2f/s" % (spd * (1.2 if vip else 1.0))
	vip_badge.visible = vip

func update_upgrade_buttons(dmg_cost: int, spd_cost: int, gold: int) -> void:
	upgrade_dmg_btn.text     = "Upgrade DMG\nCost: %s Gold" % _fmt(dmg_cost)
	upgrade_spd_btn.text     = "Upgrade SPD\nCost: %s Gold" % _fmt(spd_cost)
	upgrade_dmg_btn.disabled = gold < dmg_cost
	upgrade_spd_btn.disabled = gold < spd_cost

# ============================================================
# STATUS NOTIFICATION
# ============================================================

func show_status(message: String, duration: float = 1.5) -> void:
	status_label.text    = message
	status_label.visible = true
	status_label.modulate.a = 1.0
	var tween = create_tween()
	tween.tween_interval(duration - 0.4)
	tween.tween_property(status_label, "modulate:a", 0.0, 0.4)
	await tween.finished
	status_label.visible = false
	status_label.modulate.a = 1.0

# ============================================================
# GEMS SHOP POPUP
# ============================================================

func show_gems_shop() -> void:
	gems_popup.visible = true

func _hide_gems_shop() -> void:
	gems_popup.visible = false

# ============================================================
# BUTTON SIGNAL HANDLERS
# (Connected via [connection] entries in main.tscn)
# ============================================================

func _on_upgrade_damage_pressed() -> void:
	game.upgrade_damage()

func _on_upgrade_speed_pressed() -> void:
	game.upgrade_speed()

func _on_buy_gems_pressed() -> void:
	show_gems_shop()

func _on_buy_vip_pressed() -> void:
	game.purchase_vip()

func _on_gems_100_pressed() -> void:
	_hide_gems_shop()
	game.buy_gems_package("gems_100")

func _on_gems_500_pressed() -> void:
	_hide_gems_shop()
	game.buy_gems_package("gems_500")

func _on_gems_1200_pressed() -> void:
	_hide_gems_shop()
	game.buy_gems_package("gems_1200")

func _on_gems_shop_close_pressed() -> void:
	_hide_gems_shop()

# ============================================================
# HELPERS
# ============================================================

func _fmt(n: int) -> String:
	if n >= 1_000_000:
		return "%.1fM" % (n / 1_000_000.0)
	if n >= 1_000:
		return "%.1fK" % (n / 1_000.0)
	return str(n)
