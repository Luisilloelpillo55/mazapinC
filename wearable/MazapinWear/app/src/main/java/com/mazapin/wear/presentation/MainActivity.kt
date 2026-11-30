package com.mazapin.wear.presentation

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.work.WorkManager
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.wear.compose.material.items
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextField
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.Card
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ExperimentalWearMaterialApi
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.ScalingLazyColumn
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.Vignette
import androidx.wear.compose.material.VignettePosition
import androidx.wear.compose.material.rememberScalingLazyListState
import com.mazapin.wear.presentation.theme.MazapinWearTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import android.util.Log
import android.content.Intent
import android.content.IntentFilter
import android.content.BroadcastReceiver

class MainActivity : ComponentActivity() {
    private lateinit var prefs: SharedPreferences
    private lateinit var notificationPermissionLauncher: ActivityResultLauncher<String>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = WearableSecurePreferences.get(this)
        WorkManager.getInstance(this).cancelUniqueWork("mazapin_offer_worker")
        notificationPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* permiso concedido o no */ }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        createMazapinNotificationChannel(this)

        try {
            setContent {
                MazapinWearTheme {
                    MazapinWearApp(
                        context = this,
                        prefs = prefs,
                        transitionProductId = intent.getStringExtra("offer_product_id")
                    )
                }
            }
        } catch (e: Exception) {
            Log.e("MainActivity", "Error setting content", e)
        }
        if (!prefs.getString("wearable_device_token", null).isNullOrBlank()) {
            WearableSocketService.start(this)
        }
    }

    override fun onNewIntent(newIntent: Intent?) {
        super.onNewIntent(newIntent)
        if (newIntent == null) return
        setIntent(newIntent)
        val productId = newIntent.getStringExtra("offer_product_id")
        if (!productId.isNullOrBlank()) {
            val intent = Intent("com.mazapin.wear.ACTION_DEEP_LINK_PRODUCT")
            intent.putExtra("productId", productId)
            sendBroadcast(intent)
        }
    }
}

@OptIn(ExperimentalWearMaterialApi::class)
@Composable
fun MazapinWearApp(
    context: Context,
    prefs: SharedPreferences,
    transitionProductId: String?
) {
    val scope = rememberCoroutineScope()
    var token by rememberSaveable { mutableStateOf(prefs.getString("jwt_token", null)) }
    var products by remember { mutableStateOf<List<Product>>(emptyList()) }
    var cartItems by remember { mutableStateOf<List<com.mazapin.wear.presentation.CartItem>>(emptyList()) }
    var loading by rememberSaveable { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var selectedProductId by rememberSaveable { mutableStateOf(transitionProductId) }
    var selectedProductQuantity by rememberSaveable { mutableStateOf(1) }
    var showQuantityDialog by rememberSaveable { mutableStateOf(!transitionProductId.isNullOrBlank()) }
    var notificationsEnabled by rememberSaveable { mutableStateOf(prefs.getBoolean("notifications_enabled", true)) }
    var pairingCodeInput by rememberSaveable { mutableStateOf("") }
    var pairingError by rememberSaveable { mutableStateOf<String?>(null) }

    val connected = token?.isNotBlank() == true
    val selectedProduct = products.find { it.id == selectedProductId }
    val listState = rememberScalingLazyListState()

    DisposableEffect(Unit) {
        val recv = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                when (intent?.action) {
                    WearableSocketService.ACTION_PRODUCT_ADDED -> scope.launch {
                        try {
                            products = loadProductsSuspend(context)
                            message = "Nuevo producto sincronizado."
                        } catch (error: Exception) {
                            message = error.message ?: "No se pudo actualizar el catálogo."
                        }
                    }
                    WearableSocketService.ACTION_TOKEN_UPDATED,
                    WearableSocketService.ACTION_CONNECTION_CHANGED -> {
                        token = prefs.getString("jwt_token", null)
                        if (token != null) message = "Sincronización en tiempo real activa."
                    }
                    WearableSocketService.ACTION_PAIRING_REVOKED -> {
                        token = null
                        products = emptyList()
                        cartItems = emptyList()
                        message = "Vinculación revocada. Introduce el código de tu cuenta."
                    }
                    "com.mazapin.wear.ACTION_CART_UPDATE" -> scope.launch {
                        try {
                            cartItems = loadCartSuspend(context)
                        } catch (error: Exception) {
                            message = error.message ?: "No se pudo actualizar el carrito."
                        }
                    }
                    "com.mazapin.wear.ACTION_DEEP_LINK_PRODUCT" -> {
                        val productId = intent.getStringExtra("productId")
                        if (!productId.isNullOrBlank()) {
                            selectedProductId = productId
                            selectedProductQuantity = 1
                            showQuantityDialog = true
                        }
                    }
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(WearableSocketService.ACTION_PRODUCT_ADDED)
            addAction(WearableSocketService.ACTION_TOKEN_UPDATED)
            addAction(WearableSocketService.ACTION_CONNECTION_CHANGED)
            addAction(WearableSocketService.ACTION_PAIRING_REVOKED)
            addAction("com.mazapin.wear.ACTION_CART_UPDATE")
            addAction("com.mazapin.wear.ACTION_DEEP_LINK_PRODUCT")
        }
        try {
            context.registerReceiver(recv, filter, Context.RECEIVER_NOT_EXPORTED)
        } catch (_: Exception) {
            context.registerReceiver(recv, filter)
        }
        onDispose { try { context.unregisterReceiver(recv) } catch (_: Exception) {} }
    }

    LaunchedEffect(token) {
        if (connected) {
            try {
                products = loadProductsSuspend(context)
            } catch (e: Exception) {
                message = e.message ?: "No se pudieron cargar productos"
            }
        } else {
            products = emptyList()
        }
    }

    LaunchedEffect(Unit) {
        // keep cart in sync periodically when connected
        while (true) {
            if (connected) {
                try {
                    cartItems = loadCartSuspend(context)
                } catch (e: Exception) {
                    // silently fail, will retry next cycle
                }
            }
            delay(30000)
        }
    }

    Scaffold(
        timeText = { TimeText() },
        vignette = { Vignette(VignettePosition.TopAndBottom) },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) }
    ) {
        ScalingLazyColumn(
            state = listState,
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                WearHeader(connected = connected, offerCount = products.size, statusMessage = message)
            }
            item {
                WearActionSection(
                    connected = connected,
                    notificationsEnabled = notificationsEnabled,
                    cartItemsCount = cartItems.count { !it.isReserved },
                    pairingCode = pairingCodeInput,
                    pairingError = pairingError,
                    onPairingCodeChange = { pairingCodeInput = it; pairingError = null },
                    onRefresh = {
                        scope.launch {
                            loading = true
                            try {
                                when (val status = refreshWearableTokenState(context, prefs)) {
                                    is WearableTokenCheck.Connected -> {
                                        token = status.token
                                        products = loadProductsSuspend(context)
                                        WearableSocketService.start(context)
                                    }
                                    WearableTokenCheck.Disconnected -> {
                                        token = null
                                        products = emptyList()
                                        cartItems = emptyList()
                                        message = "Wearable desconectado. Sincroniza desde tu cuenta web."
                                    }
                                    WearableTokenCheck.Unreachable -> {
                                        val savedToken = prefs.getString("jwt_token", null)
                                        token = savedToken
                                        message = if (savedToken.isNullOrBlank()) {
                                            "No se pudo conectar. Comprueba la red e inténtalo de nuevo."
                                        } else {
                                            "Conexión temporal perdida; se conservaron la sesión y la sincronización."
                                        }
                                    }
                                }
                            } catch (e: Exception) {
                                message = e.message ?: "Error al actualizar"
                            } finally {
                                loading = false
                            }
                        }
                    },
                    onToggleNotifications = {
                        notificationsEnabled = !notificationsEnabled
                        prefs.edit().putBoolean("notifications_enabled", notificationsEnabled).apply()
                        message = if (notificationsEnabled) "Notificaciones activadas" else "Notificaciones desactivadas"
                    },
                    onLogout = {
                        scope.launch {
                            loading = true
                            try {
                                val deviceId = prefs.getString("wearable_device_id", null)
                                val deviceToken = prefs.getString("wearable_device_token", null)
                                if (deviceId.isNullOrBlank() || deviceToken.isNullOrBlank()) {
                                    throw IllegalStateException("No se encontraron credenciales para desconectar el wearable.")
                                }
                                val response = BackendApiFactory.create(context).unpairWearable(
                                    UnpairRequest(deviceId = deviceId, deviceToken = deviceToken)
                                )
                                if (!response.success) throw IllegalStateException(response.message ?: "No se pudo desconectar.")
                                WearableSocketService.stop(context)
                                prefs.edit()
                                    .remove("jwt_token")
                                    .remove("wearable_device_token")
                                    .remove("pairing_code")
                                    .putBoolean("notifications_enabled", false)
                                    .apply()
                                token = null
                                products = emptyList()
                                cartItems = emptyList()
                                notificationsEnabled = false
                                pairingCodeInput = ""
                                pairingError = null
                                message = response.message ?: "El wearable quedó desconectado."
                            } catch (e: Exception) {
                                message = e.message ?: "Error al cerrar sesión"
                            } finally {
                                loading = false
                            }
                        }
                    },
                    onSync = {
                        scope.launch {
                            loading = true
                            pairingError = null
                            try {
                                val sanitizedCode = pairingCodeInput.trim().uppercase()
                                if (sanitizedCode.isBlank()) {
                                    pairingError = "Introduce tu código de sincronización"
                                    return@launch
                                }
                                val deviceId = prefs.getString("wearable_device_id", null)
                                    ?: WearableSocketService.newDeviceId().also {
                                        prefs.edit().putString("wearable_device_id", it).apply()
                                    }
                                val response = pairWearableByCode(context, sanitizedCode, deviceId)
                                val remoteToken = response?.token
                                val deviceToken = response?.deviceToken
                                if (!remoteToken.isNullOrEmpty() && !deviceToken.isNullOrEmpty()) {
                                    token = remoteToken
                                    prefs.edit()
                                        .putString("jwt_token", remoteToken)
                                        .putString("wearable_device_id", response.deviceId ?: deviceId)
                                        .putString("wearable_device_token", deviceToken)
                                        .putString("pairing_code", sanitizedCode)
                                        .putBoolean("notifications_enabled", true)
                                        .apply()
                                    notificationsEnabled = true
                                    pairingCodeInput = sanitizedCode
                                    WearableSocketService.start(context)
                                    products = loadProductsSuspend(context)
                                    message = "Vinculado. El reloj se sincronizará automáticamente."
                                } else {
                                    token = null
                                    products = emptyList()
                                    cartItems = emptyList()
                                    pairingError = "Código no válido o no asociado a ninguna cuenta"
                                    message = "No hay token configurado. Sincronízalo desde tu cuenta web."
                                }
                            } catch (e: Exception) {
                                pairingError = e.message ?: "Error al sincronizar"
                                message = e.message ?: "Error al sincronizar"
                            } finally {
                                loading = false
                            }
                        }
                    }
                )
            }
            if (loading) {
                item {
                    WearInfoCard("Cargando ofertas...")
                }
            }
            if (!connected) {
                item {
                    WearInfoCard("Conecta tu cuenta Mazapin desde la web para recibir ofertas y notificaciones en tu reloj.")
                }
            } else if (products.isEmpty() && !loading) {
                item {
                    WearInfoCard("No hay ofertas disponibles en este momento. Intenta actualizar más tarde.")
                }
            }
            items(products) { product ->
                val reservedItem = cartItems.find { it.productId == product.id && it.isReserved }
                val reservedQty = reservedItem?.quantity ?: 0
                OfferTile(
                    product = product,
                    reservedQuantity = reservedQty,
                    onReserveClick = {
                        selectedProductId = product.id
                        selectedProductQuantity = 1
                        showQuantityDialog = true
                    },
                    onUnreserveClick = if (reservedItem != null) {
                        {
                            scope.launch {
                                loading = true
                                try {
                                    val resMsg = unreserveCartItemSuspend(context, reservedItem.id, product.id)
                                    message = resMsg
                                    try {
                                        context.sendBroadcast(Intent("com.mazapin.wear.ACTION_CART_UPDATE"))
                                    } catch (e: Exception) {
                                        Log.w("MainActivity", "Could not send cart refresh broadcast", e)
                                    }
                                    val newProducts = loadProductsSuspend(context)
                                    val newCart = loadCartSuspend(context)
                                    products = newProducts
                                    cartItems = newCart
                                } catch (e: Exception) {
                                    message = e.message ?: "Error al desapartar"
                                } finally {
                                    loading = false
                                }
                            }
                        }
                    } else null
                )
            }
            item {
                Spacer(modifier = Modifier.height(10.dp))
            }
        }
    }

    if (showQuantityDialog && selectedProduct != null) {
        ReserveQuantityDialog(
            product = selectedProduct,
            quantity = selectedProductQuantity,
            onQuantityChange = { selectedProductQuantity = it },
            onReserve = {
                scope.launch {
                    loading = true
                    showQuantityDialog = false
                    try {
                        val resultMessage = reserveProductSuspend(context, selectedProduct, selectedProductQuantity)
                        message = resultMessage
                        try {
                            val refreshIntent = Intent("com.mazapin.wear.ACTION_CART_UPDATE")
                            context.sendBroadcast(refreshIntent)
                        } catch (e: Exception) {
                            // ignore broadcast issues
                        }
                        delay(300)
                        // reload products and cart after reserving
                        val newProducts = loadProductsSuspend(context)
                        products = newProducts
                        val newCart = loadCartSuspend(context)
                        cartItems = newCart
                    } catch (e: Exception) {
                        message = e.message ?: "Error al apartar"
                    } finally {
                        loading = false
                    }
                }
            },
            onDismiss = { showQuantityDialog = false }
        )
    }

}

@Composable
fun WearHeader(connected: Boolean, offerCount: Int, statusMessage: String?) {
    Card(onClick = {}, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Mazapin Wear", style = MaterialTheme.typography.title2)
            Text(
                if (connected) "Conectado · $offerCount ofertas activas" else "Sincronización pendiente",
                style = MaterialTheme.typography.body1,
                textAlign = TextAlign.Start
            )
            statusMessage?.let {
                Text(it, style = MaterialTheme.typography.body2, textAlign = TextAlign.Start)
            }
        }
    }
}

@OptIn(ExperimentalWearMaterialApi::class)
@Composable
fun WearActionSection(
    connected: Boolean,
    notificationsEnabled: Boolean,
    cartItemsCount: Int = 0,
    pairingCode: String = "",
    pairingError: String? = null,
    onPairingCodeChange: (String) -> Unit = {},
    onRefresh: () -> Unit,
    onToggleNotifications: () -> Unit,
    onLogout: (() -> Unit)? = null,
    onSync: () -> Unit,
    onViewCart: (() -> Unit)? = null
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        if (connected) {
            Chip(onClick = onRefresh, label = { Text("Buscar ofertas") })
            onLogout?.let {
                Chip(onClick = it, label = { Text("Cerrar sesión") })
            }
        }
        if (!connected) {
            OutlinedTextField(
                value = pairingCode,
                onValueChange = onPairingCodeChange,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(70.dp),
                label = { androidx.compose.material3.Text("Código", color = Color.Black) },
                singleLine = true,
                textStyle = androidx.compose.ui.text.TextStyle(
                    color = Color.Black,
                    fontSize = androidx.compose.ui.unit.TextUnit.Unspecified
                ),
                colors = androidx.compose.material3.TextFieldDefaults.colors(
                    focusedTextColor = Color.Black,
                    unfocusedTextColor = Color.Black,
                    focusedContainerColor = Color.White,
                    unfocusedContainerColor = Color.White,
                    cursorColor = Color.Black,
                    focusedIndicatorColor = Color.Black,
                    unfocusedIndicatorColor = Color.Black,
                    focusedLabelColor = Color.Black,
                    unfocusedLabelColor = Color.Black
                )
            )
            if (!pairingError.isNullOrBlank()) {
                Text(pairingError, style = MaterialTheme.typography.body2, color = Color.Red)
            }
            Chip(onClick = onSync, label = { Text("Sincronizar cuenta") })
        }
        Chip(onClick = onToggleNotifications, label = { Text(if (notificationsEnabled) "Desactivar notificaciones" else "Activar notificaciones") })
    }
}

@Composable
fun WearInfoCard(text: String) {
    Card(onClick = {}, modifier = Modifier.fillMaxWidth()) {
        Text(
            text,
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            style = MaterialTheme.typography.body2,
            textAlign = TextAlign.Center
        )
    }
}

@Composable
fun OfferTile(
    product: Product,
    reservedQuantity: Int = 0,
    onReserveClick: () -> Unit,
    onUnreserveClick: (() -> Unit)? = null
) {
    Card(onClick = {}, modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(product.title, style = MaterialTheme.typography.title3)
            Text(product.description ?: "Oferta especial", style = MaterialTheme.typography.body2, maxLines = 2, textAlign = TextAlign.Start)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column {
                    Text("Stock: ${product.stock}", style = MaterialTheme.typography.body2)
                    if (reservedQuantity > 0) {
                        Text("Apartado: $reservedQuantity", style = MaterialTheme.typography.body2, color = androidx.compose.material3.MaterialTheme.colorScheme.primary)
                    }
                }
            }
            if (reservedQuantity > 0 && onUnreserveClick != null) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = onReserveClick, modifier = Modifier.weight(1f)) {
                        Text("Más")
                    }
                    Button(onClick = onUnreserveClick, modifier = Modifier.weight(1f)) {
                        Text("Quitar")
                    }
                }
            } else {
                Button(onClick = onReserveClick, modifier = Modifier.fillMaxWidth()) {
                    Text("Apartar")
                }
            }
        }
    }
}

@OptIn(ExperimentalWearMaterialApi::class)
@Composable
fun ReserveQuantityDialog(
    product: Product,
    quantity: Int,
    onQuantityChange: (Int) -> Unit,
    onReserve: () -> Unit,
    onDismiss: () -> Unit
) {
    var inputValue by rememberSaveable { mutableStateOf(quantity.toString()) }
    var inputError by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(quantity) {
        inputValue = quantity.toString()
        inputError = false
    }

    val scrollState = rememberScrollState()

    Dialog(onDismissRequest = onDismiss) {
        Card(
            onClick = {},
            modifier = Modifier
                .fillMaxWidth()
                .padding(8.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(14.dp)
                    .heightIn(min = 220.dp, max = 360.dp)
                    .verticalScroll(scrollState),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text("Apartar ${product.title}", style = MaterialTheme.typography.title2)
                Text("Stock disponible: ${product.stock}", style = MaterialTheme.typography.body2)

                OutlinedTextField(
                    value = inputValue,
                    onValueChange = { newValue ->
                        inputValue = newValue.filter { it.isDigit() }
                        val parsed = inputValue.toIntOrNull()
                        inputError = parsed == null || parsed < 1 || parsed > product.stock
                        if (!inputError && parsed != null) {
                            onQuantityChange(parsed.coerceIn(1, product.stock))
                        }
                    },
                    label = { androidx.compose.material3.Text("Cantidad", color = Color.White) },
                    keyboardOptions = KeyboardOptions.Default.copy(keyboardType = KeyboardType.Number),
                    isError = inputError,
                    textStyle = androidx.compose.ui.text.TextStyle(color = Color.White),
                    colors = androidx.compose.material3.TextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        cursorColor = Color.White,
                        focusedIndicatorColor = Color.White,
                        unfocusedIndicatorColor = Color.White,
                        focusedLabelColor = Color.White,
                        unfocusedLabelColor = Color.White,
                        focusedContainerColor = Color.Transparent,
                        unfocusedContainerColor = Color.Transparent
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                if (inputError) {
                    Text(
                        text = "Ingresa un número entre 1 y ${product.stock}",
                        style = MaterialTheme.typography.body2,
                        color = androidx.compose.material3.MaterialTheme.colorScheme.error,
                        textAlign = TextAlign.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 4.dp)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Button(
                        onClick = {
                            val next = (quantity - 1).coerceAtLeast(1)
                            onQuantityChange(next)
                            inputValue = next.toString()
                            inputError = false
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("-")
                    }
                    Button(
                        onClick = {
                            val next = (quantity + 1).coerceAtMost(product.stock)
                            onQuantityChange(next)
                            inputValue = next.toString()
                            inputError = false
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("+")
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Button(
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Cancelar")
                    }
                    Button(
                        onClick = onReserve,
                        enabled = !inputError,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Confirmar")
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
            }
        }
    }
}

suspend fun loadProductsSuspend(context: Context): List<Product> = withContext(kotlinx.coroutines.Dispatchers.IO) {
    val api = BackendApiFactory.create(context)
    api.getProducts()
}

suspend fun loadCartSuspend(context: Context): List<com.mazapin.wear.presentation.CartItem> = withContext(kotlinx.coroutines.Dispatchers.IO) {
    val api = BackendApiFactory.create(context)
    api.getCart()
}

suspend fun reserveProductSuspend(context: Context, product: Product, quantity: Int = 1): String = withContext(kotlinx.coroutines.Dispatchers.IO) {
    val api = BackendApiFactory.create(context)
    val addResponse = api.addCartItem(CartRequest(productId = product.id, quantity = quantity, source = "wearable"))
    val cartId = addResponse.item?.id ?: throw Exception("No se pudo agregar al carrito")
    api.reserveCartItem(cartId)
    "$quantity unidad${if (quantity > 1) "es" else ""} apartada${if (quantity > 1) "s" else ""}"
}

suspend fun unreserveCartItemSuspend(context: Context, cartItemId: String, fallbackProductId: String? = null): String = withContext(kotlinx.coroutines.Dispatchers.IO) {
    val api = BackendApiFactory.create(context)
    val candidateId = runCatching {
        api.getCart().firstOrNull { cart ->
            (cart.id == cartItemId || (fallbackProductId != null && cart.productId == fallbackProductId)) && cart.isReserved
        }?.id ?: cartItemId
    }.getOrDefault(cartItemId)

    try {
        val response = api.unreserveCartItem(candidateId)
        if (response.item == null) {
            throw Exception("No se pudo recuperar el item desapartado")
        }
        return@withContext "Producto desapartado correctamente"
    } catch (e: retrofit2.HttpException) {
        if (e.code() == 404 || e.code() == 400) {
            val currentCart = runCatching { api.getCart() }.getOrNull() ?: emptyList()
            val fallbackItemId = currentCart.firstOrNull { cart ->
                (fallbackProductId != null && cart.productId == fallbackProductId) && cart.isReserved
            }?.id
            if (fallbackItemId != null) {
                val retryResponse = api.unreserveCartItem(fallbackItemId)
                if (retryResponse.item == null) {
                    throw Exception("No se pudo recuperar el item desapartado")
                }
                return@withContext "Producto desapartado correctamente"
            }
        }
        throw Exception(e.message ?: "No se pudo quitar el apartado")
    } catch (e: Exception) {
        val currentCart = runCatching { api.getCart() }.getOrNull() ?: emptyList()
        val fallbackItemId = currentCart.firstOrNull { cart ->
            (fallbackProductId != null && cart.productId == fallbackProductId) && cart.isReserved
        }?.id
        if (fallbackItemId != null) {
            val retryResponse = api.unreserveCartItem(fallbackItemId)
            if (retryResponse.item != null) {
                return@withContext "Producto desapartado correctamente"
            }
        }
        throw Exception(e.message ?: "No se pudo quitar el apartado")
    }
}

sealed class WearableTokenCheck {
    data class Connected(val token: String) : WearableTokenCheck()
    data object Disconnected : WearableTokenCheck()
    data object Unreachable : WearableTokenCheck()
}

suspend fun pairWearableByCode(context: Context, code: String, deviceId: String): PairResponse? {
    return withContext(kotlinx.coroutines.Dispatchers.IO) {
        val api = BackendApiFactory.create(context)
        api.pairWearable(
            PairRequest(
                pairingCode = code.trim().uppercase(),
                deviceId = deviceId,
                deviceName = "Mazapin Wear"
            )
        )
    }
}

suspend fun refreshWearableTokenState(context: Context, prefs: SharedPreferences): WearableTokenCheck {
    return withContext(kotlinx.coroutines.Dispatchers.IO) {
        val deviceId = prefs.getString("wearable_device_id", null)
        val deviceToken = prefs.getString("wearable_device_token", null)
        if (deviceId.isNullOrBlank() || deviceToken.isNullOrBlank()) {
            return@withContext WearableTokenCheck.Disconnected
        }

        try {
            val response = BackendApiFactory.create(context).refreshWearableSession(
                WearableSessionRequest(deviceId, deviceToken)
            )
            prefs.edit().putString("jwt_token", response.token).apply()
            WearableTokenCheck.Connected(response.token)
        } catch (error: retrofit2.HttpException) {
            if (error.code() == 401 || error.code() == 403) {
                prefs.edit()
                    .remove("jwt_token")
                    .remove("wearable_device_token")
                    .remove("pairing_code")
                    .apply()
                WearableTokenCheck.Disconnected
            } else {
                WearableTokenCheck.Unreachable
            }
        } catch (_: Exception) {
            WearableTokenCheck.Unreachable
        }
    }
}
