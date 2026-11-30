package com.mazapin.wear.presentation

import android.content.Context
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem

class AuthDataListener(private val context: Context) : DataClient.OnDataChangedListener {
    override fun onDataChanged(events: DataEventBuffer) {
        for (event in events) {
            if (event.type == DataEvent.TYPE_CHANGED) {
                val item = event.dataItem
                if (item.uri.path == "/auth_token") {
                    val dataMap = DataMapItem.fromDataItem(item).dataMap
                    val token = dataMap.getString("token")
                    token?.let {
                        WearableSecurePreferences.get(context)
                            .edit().putString("jwt_token", it).apply()
                    }
                }
            }
        }
    }
}