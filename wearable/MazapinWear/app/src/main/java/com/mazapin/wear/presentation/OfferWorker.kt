package com.mazapin.wear.presentation

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class OfferWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val api = BackendApiFactory.create(applicationContext)
        try {
            val offers = api.getProducts().filter { it.stock > 0 }.sortedByDescending { !it.badge.isNullOrBlank() }
            val offer = offers.firstOrNull()
            if (offer != null) {
                createMazapinNotificationChannel(applicationContext)
                showOfferNotification(applicationContext, offer)
            }
            Result.success()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}