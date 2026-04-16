extends Node

# ============================================================
# BILLING SYSTEM - Mock Google Play Billing
#
# Structure mirrors the real plugin so you can swap in the real
# implementation later without touching main.gd or ui.gd.
#
# Real plugin: https://github.com/godotengine/godot-google-play-billing
# ============================================================

signal purchase_completed(product_id: String, success: bool)

# ---------- Product IDs (must match Google Play Console) ----------
const GEMS_100    = "gems_100"
const GEMS_500    = "gems_500"
const GEMS_1200   = "gems_1200"
const VIP_MONTHLY = "vip_monthly"

# Gem amounts per product
const GEM_AMOUNTS: Dictionary = {
	GEMS_100:  100,
	GEMS_500:  500,
	GEMS_1200: 1200
}

# Prices shown to the user (localise in production via Play Billing)
const PRODUCT_PRICES: Dictionary = {
	GEMS_100:    "$0.99",
	GEMS_500:    "$4.99",
	GEMS_1200:   "$9.99",
	VIP_MONTHLY: "$4.99/mo"
}

# ============================================================
# MOCK PURCHASE FUNCTIONS
# Replace the bodies with real Google Play Billing calls.
# ============================================================

func purchase_gems(product_id: String) -> void:
	# TODO (real billing):
	#   var payment = Engine.get_singleton("GodotGooglePlayBilling")
	#   payment.purchase(product_id)
	#   Connect payment.purchases_updated -> _on_purchases_updated
	print("[Billing] Mock gem purchase: ", product_id)
	await get_tree().create_timer(0.4).timeout
	emit_signal("purchase_completed", product_id, GEM_AMOUNTS.has(product_id))

func purchase_vip_subscription() -> void:
	# TODO (real billing):
	#   Use SubscriptionOfferDetails + launchBillingFlow
	print("[Billing] Mock VIP subscription")
	await get_tree().create_timer(0.4).timeout
	emit_signal("purchase_completed", VIP_MONTHLY, true)

func check_subscription_status() -> void:
	# TODO (real billing):
	#   payment.queryPurchasesAsync(BillingClient.ProductType.SUBS)
	print("[Billing] Checking subscription status (mock — relies on saved state)")

# ============================================================
# HELPERS
# ============================================================

func get_gem_amount(product_id: String) -> int:
	return GEM_AMOUNTS.get(product_id, 0)

func get_price_label(product_id: String) -> String:
	return PRODUCT_PRICES.get(product_id, "")

# ============================================================
# HOW TO WIRE UP REAL GOOGLE PLAY BILLING (Godot 4)
# ============================================================
# 1. Download the Godot Google Play Billing plugin and place the
#    .aar + .gdap files into android/plugins/
#
# 2. In _ready():
#      var payment = Engine.get_singleton("GodotGooglePlayBilling")
#      payment.startConnection()
#      payment.connected.connect(_on_billing_connected)
#      payment.purchases_updated.connect(_on_purchases_updated)
#
# 3. After connected, query available products:
#      payment.querySkuDetails([GEMS_100, GEMS_500, ...], "inapp")
#      payment.querySkuDetails([VIP_MONTHLY], "subs")
#
# 4. Launch purchase:
#      payment.purchase(product_id)
#
# 5. Handle result:
#      func _on_purchases_updated(purchases):
#          for p in purchases:
#              if p.purchase_state == 1:  # PURCHASED
#                  payment.acknowledgePurchase(p.purchase_token)
#                  emit_signal("purchase_completed", p.sku, true)
#
# 6. Server-side receipt validation is strongly recommended before
#    granting premium items in a live title.
# ============================================================
