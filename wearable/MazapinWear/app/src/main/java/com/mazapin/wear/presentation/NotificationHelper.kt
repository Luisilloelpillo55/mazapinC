package com.mazapin.wear.presentation

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

private const val MAZAPIN_CHANNEL_ID = "mazapin_offers_channel"
private const val MAZAPIN_CHANNEL_NAME = "Mazapin Ofertas"
private const val MAZAPIN_CHANNEL_DESC = "Notificaciones de ofertas y apartados"

fun createMazapinNotificationChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val existing = manager.getNotificationChannel(MAZAPIN_CHANNEL_ID)
    if (existing != null) return
    val channel = NotificationChannel(MAZAPIN_CHANNEL_ID, MAZAPIN_CHANNEL_NAME, NotificationManager.IMPORTANCE_HIGH).apply {
        description = MAZAPIN_CHANNEL_DESC
    }
    manager.createNotificationChannel(channel)
}

fun showOfferNotification(context: Context, product: Product) {
    val intent = Intent(context, MainActivity::class.java).apply { putExtra("offer_product_id", product.id) }
    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE else PendingIntent.FLAG_UPDATE_CURRENT
    val pending = PendingIntent.getActivity(context, product.id.hashCode(), intent, pendingFlags)
    val title = product.title
    val body = buildString {
        if (!product.description.isNullOrBlank()) append(product.description)
        if (!product.badge.isNullOrBlank()) {
            if (isNotEmpty()) append(" • ")
            append(product.badge)
        }
        append(" • Stock: ${product.stock}")
    }
    val notif = NotificationCompat.Builder(context, MAZAPIN_CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(body)
        .setContentIntent(pending)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
    NotificationManagerCompat.from(context).notify(product.id.hashCode(), notif)
}

fun showNewProductNotification(context: Context, product: Product) {
    val intent = Intent(context, MainActivity::class.java).apply { putExtra("offer_product_id", product.id) }
    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE else PendingIntent.FLAG_UPDATE_CURRENT
    val pending = PendingIntent.getActivity(context, product.id.hashCode(), intent, pendingFlags)
    val title = "¡Nuevo producto disponible!!"
    val body = buildString {
        append(product.title)
        if (!product.description.isNullOrBlank()) append(" • ${product.description}")
        if (!product.badge.isNullOrBlank()) append(" • ${product.badge}")
        append(" • Stock: ${product.stock}")
    }
    val notif = NotificationCompat.Builder(context, MAZAPIN_CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(body)
        .setContentIntent(pending)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
    NotificationManagerCompat.from(context).notify(product.id.hashCode(), notif)
}