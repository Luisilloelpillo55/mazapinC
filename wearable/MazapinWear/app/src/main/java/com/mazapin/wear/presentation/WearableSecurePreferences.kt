package com.mazapin.wear.presentation

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

object WearableSecurePreferences {
    private const val SECURE_PREFERENCES_NAME = "mazapin_wear_secure"
    private const val LEGACY_PREFERENCES_NAME = "mazapin_wear"
    private const val MIGRATION_COMPLETE_KEY = "legacy_preferences_migrated"

    @Synchronized
    fun get(context: Context): SharedPreferences {
        val appContext = context.applicationContext
        val masterKey = MasterKey.Builder(appContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        val securePreferences = EncryptedSharedPreferences.create(
            appContext,
            SECURE_PREFERENCES_NAME,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
        if (!securePreferences.getBoolean(MIGRATION_COMPLETE_KEY, false)) {
            migrateLegacyPreferences(appContext, securePreferences)
        }
        return securePreferences
    }

    private fun migrateLegacyPreferences(
        context: Context,
        securePreferences: SharedPreferences
    ) {
        val legacyPreferences = context.getSharedPreferences(
            LEGACY_PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        val legacyValues = legacyPreferences.all
        if (legacyValues.isEmpty()) {
            context.deleteSharedPreferences(LEGACY_PREFERENCES_NAME)
            check(securePreferences.edit().putBoolean(MIGRATION_COMPLETE_KEY, true).commit()) {
                "Could not mark wearable preferences as migrated"
            }
            return
        }

        val editor = securePreferences.edit()
        for ((key, value) in legacyValues) {
            if (securePreferences.contains(key)) continue
            when (value) {
                is String -> editor.putString(key, value)
                is Boolean -> editor.putBoolean(key, value)
                is Int -> editor.putInt(key, value)
                is Long -> editor.putLong(key, value)
                is Float -> editor.putFloat(key, value)
                is Set<*> -> {
                    val strings = value.filterIsInstance<String>()
                    check(strings.size == value.size) {
                        "Unsupported legacy preference value for $key"
                    }
                    editor.putStringSet(key, strings.toSet())
                }
                else -> error("Unsupported legacy preference value for $key")
            }
        }

        check(editor.commit()) { "Could not migrate wearable preferences to encrypted storage" }
        check(legacyPreferences.edit().clear().commit()) {
            "Could not clear unencrypted wearable preferences"
        }
        context.deleteSharedPreferences(LEGACY_PREFERENCES_NAME)
        check(securePreferences.edit().putBoolean(MIGRATION_COMPLETE_KEY, true).commit()) {
            "Could not mark wearable preferences as migrated"
        }
    }
}
