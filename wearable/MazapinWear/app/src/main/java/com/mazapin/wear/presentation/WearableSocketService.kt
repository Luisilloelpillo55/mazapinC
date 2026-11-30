package com.mazapin.wear.presentation

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

class WearableSocketService : Service() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(25, TimeUnit.SECONDS)
        .build()
    private var connectionJob: Job? = null
    private var sessionJob: Job? = null
    private var socket: WebSocket? = null

    override fun onCreate() {
        super.onCreate()
        createSyncNotificationChannel()
        startForeground(SYNC_NOTIFICATION_ID, buildSyncNotification("Conectando a Mazapin"))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = WearableSecurePreferences.get(this)
        if (prefs.getString(KEY_DEVICE_ID, null).isNullOrBlank()
            || prefs.getString(KEY_DEVICE_TOKEN, null).isNullOrBlank()
        ) {
            stopSelf()
            return START_NOT_STICKY
        }

        if (connectionJob?.isActive != true) {
            connectionJob = serviceScope.launch { reconnectUntilStopped() }
        }
        if (sessionJob?.isActive != true) {
            sessionJob = serviceScope.launch { refreshSessionPeriodically() }
        }
        return START_STICKY
    }

    private suspend fun reconnectUntilStopped() {
        var retryDelayMs = 1000L
        while (serviceScope.isActive) {
            val prefs = WearableSecurePreferences.get(this)
            val deviceId = prefs.getString(KEY_DEVICE_ID, null)
            val deviceToken = prefs.getString(KEY_DEVICE_TOKEN, null)
            if (deviceId.isNullOrBlank() || deviceToken.isNullOrBlank()) {
                stopSelf()
                return
            }

            try {
                refreshAccessToken(deviceId, deviceToken)
                connectAndWait(deviceId, deviceToken)
                retryDelayMs = 1000L
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w(TAG, "WebSocket connection attempt failed: ${error.message}")
            }

            updateSyncNotification("Reconectando a Mazapin")
            delay(retryDelayMs + (0..500).random())
            retryDelayMs = (retryDelayMs * 2).coerceAtMost(MAX_RETRY_DELAY_MS)
        }
    }

    private suspend fun refreshSessionPeriodically() {
        while (serviceScope.isActive) {
            delay(SESSION_REFRESH_INTERVAL_MS)
            val prefs = WearableSecurePreferences.get(this)
            val deviceId = prefs.getString(KEY_DEVICE_ID, null) ?: continue
            val deviceToken = prefs.getString(KEY_DEVICE_TOKEN, null) ?: continue
            try {
                refreshAccessToken(deviceId, deviceToken)
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w(TAG, "Wearable session refresh failed: ${error.message}")
            }
        }
    }

    private suspend fun refreshAccessToken(deviceId: String, deviceToken: String) {
        val response = BackendApiFactory.create(this).refreshWearableSession(
            WearableSessionRequest(deviceId, deviceToken)
        )
        val prefs = WearableSecurePreferences.get(this)
        val previousToken = prefs.getString(KEY_JWT_TOKEN, null)
        prefs.edit().putString(KEY_JWT_TOKEN, response.token).apply()
        if (previousToken != response.token) {
            sendBroadcast(Intent(ACTION_TOKEN_UPDATED).setPackage(packageName))
        }
    }

    private suspend fun connectAndWait(deviceId: String, deviceToken: String) {
        suspendCancellableCoroutine { continuation ->
            val endpoint = DEFAULT_BASE_URL.trimEnd('/')
                .replaceFirst("https://", "wss://")
                .replaceFirst("http://", "ws://") + "/api/wearable/socket"
            val request = Request.Builder().url(endpoint).build()
            var authenticated = false
            val listener = object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    socket = webSocket
                    webSocket.send(
                        JSONObject()
                            .put("type", "authenticate")
                            .put("deviceId", deviceId)
                            .put("deviceToken", deviceToken)
                            .toString()
                    )
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    try {
                        val payload = JSONObject(text)
                        when (payload.optString("type")) {
                            "authenticated" -> {
                                authenticated = true
                                updateSyncNotification("Sincronizado en tiempo real")
                                sendBroadcast(Intent(ACTION_CONNECTION_CHANGED).setPackage(packageName))
                            }
                            "notification" -> handleNotification(webSocket, payload.optJSONObject("notification"))
                        }
                    } catch (error: Exception) {
                        Log.w(TAG, "Could not process wearable message: ${error.message}")
                    }
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    socket = null
                    if (code == 4003 || code == 4004) {
                        clearPairing()
                    }
                    if (continuation.isActive) continuation.resume(Unit)
                }

                override fun onFailure(webSocket: WebSocket, error: Throwable, response: Response?) {
                    socket = null
                    if (authenticated) Log.w(TAG, "WebSocket disconnected: ${error.message}")
                    if (continuation.isActive) continuation.resume(Unit)
                }
            }

            socket = httpClient.newWebSocket(request, listener)
            continuation.invokeOnCancellation {
                socket?.cancel()
                socket = null
            }
        }
    }

    private fun handleNotification(webSocket: WebSocket, notification: JSONObject?) {
        if (notification == null) return
        val notificationId = notification.optString("id")
        if (notificationId.isBlank()) return

        try {
            val prefs = WearableSecurePreferences.get(this)
            if (prefs.getBoolean(KEY_NOTIFICATIONS_ENABLED, true)) {
                val data = notification.optJSONObject("product") ?: JSONObject()
                val productId = data.optString("id", notification.optString("productId"))
                if (productId.isBlank()) {
                    throw IllegalArgumentException("La notificación no contiene un producto.")
                }
                val product = Product(
                    id = productId,
                    title = data.optString("title", notification.optString("title")),
                    description = data.optString("description"),
                    stock = data.optInt("stock"),
                    badge = data.optString("badge")
                )
                createMazapinNotificationChannel(this)
                showNewProductNotification(this, product)
                sendBroadcast(
                    Intent(ACTION_PRODUCT_ADDED)
                        .setPackage(packageName)
                        .putExtra("productId", product.id)
                )
            }
            webSocket.send(JSONObject().put("type", "ack").put("id", notificationId).toString())
        } catch (error: Exception) {
            Log.w(TAG, "Notification ${notificationId} was not acknowledged: ${error.message}")
        }
    }

    private fun clearPairing() {
        WearableSecurePreferences.get(this).edit()
            .remove(KEY_DEVICE_TOKEN)
            .remove(KEY_JWT_TOKEN)
            .remove(KEY_PAIRING_CODE)
            .apply()
        sendBroadcast(Intent(ACTION_PAIRING_REVOKED).setPackage(packageName))
    }

    private fun createSyncNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            SYNC_CHANNEL_ID,
            "Sincronización Mazapin",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Estado de la conexión del wearable con Mazapin"
            setShowBadge(false)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun buildSyncNotification(message: String): Notification =
        NotificationCompat.Builder(this, SYNC_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("Mazapin Wear")
            .setContentText(message)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()

    private fun updateSyncNotification(message: String) {
        getSystemService(NotificationManager::class.java)
            .notify(SYNC_NOTIFICATION_ID, buildSyncNotification(message))
    }

    override fun onDestroy() {
        connectionJob?.cancel()
        sessionJob?.cancel()
        socket?.close(1000, "Service stopped")
        httpClient.dispatcher.executorService.shutdown()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val TAG = "MazapinWearSocket"
        private const val KEY_DEVICE_ID = "wearable_device_id"
        private const val KEY_DEVICE_TOKEN = "wearable_device_token"
        private const val KEY_JWT_TOKEN = "jwt_token"
        private const val KEY_PAIRING_CODE = "pairing_code"
        private const val KEY_NOTIFICATIONS_ENABLED = "notifications_enabled"
        private const val SYNC_CHANNEL_ID = "mazapin_wearable_sync"
        private const val SYNC_NOTIFICATION_ID = 7001
        private const val SESSION_REFRESH_INTERVAL_MS = 10 * 60 * 1000L
        private const val MAX_RETRY_DELAY_MS = 60 * 1000L

        const val ACTION_TOKEN_UPDATED = "com.mazapin.wear.ACTION_TOKEN_UPDATED"
        const val ACTION_PRODUCT_ADDED = "com.mazapin.wear.ACTION_PRODUCT_ADDED"
        const val ACTION_CONNECTION_CHANGED = "com.mazapin.wear.ACTION_CONNECTION_CHANGED"
        const val ACTION_PAIRING_REVOKED = "com.mazapin.wear.ACTION_PAIRING_REVOKED"

        fun start(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, WearableSocketService::class.java)
            )
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, WearableSocketService::class.java))
        }

        fun newDeviceId(): String = UUID.randomUUID().toString()
    }
}
