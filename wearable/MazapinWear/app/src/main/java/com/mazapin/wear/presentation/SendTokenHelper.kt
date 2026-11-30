package com.mazapin.mobile.presentation

import android.content.Context
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

object SendTokenHelper {
    fun sendTokenToWear(context: Context, jwtToken: String) {
        val putReq = PutDataMapRequest.create("/auth_token")
        putReq.dataMap.putString("token", jwtToken)
        putReq.dataMap.putLong("timestamp", System.currentTimeMillis())
        val request = putReq.asPutDataRequest()
        Wearable.getDataClient(context).putDataItem(request)
            .addOnSuccessListener { }
            .addOnFailureListener { }
    }
}