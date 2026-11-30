package com.mazapin.wear.presentation

import android.content.Context
import com.mazapin.wear.BuildConfig
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import java.util.concurrent.TimeUnit

const val DEFAULT_BASE_URL = BuildConfig.MAZAPIN_API_BASE_URL

data class User(val id: String, val email: String, val role: String)
data class LoginRequest(val email: String, val password: String)
data class LoginResponse(val token: String, val user: User)
data class PairRequest(
    val pairingCode: String? = null,
    val code: String? = null,
    val token: String? = null,
    val deviceId: String? = null,
    val deviceName: String? = null
)
data class PairResponse(
    val success: Boolean = false,
    val token: String? = null,
    val deviceToken: String? = null,
    val deviceId: String? = null,
    val message: String? = null,
    val pairingCode: String? = null,
    val user: User? = null
)
data class UnpairRequest(
    val token: String? = null,
    val userId: String? = null,
    val deviceId: String? = null,
    val deviceToken: String? = null
)
data class UnpairResponse(val success: Boolean = false, val message: String? = null, val userId: String? = null)
data class WearableSessionRequest(val deviceId: String, val deviceToken: String)
data class WearableSessionResponse(val token: String, val user: User)
data class Product(val id: String, val title: String, val description: String? = null, val stock: Int = 0, val badge: String? = null)
data class CartRequest(val productId: String, val quantity: Int, val source: String? = "wearable")
data class AddCartResponse(val item: CartItem?)
data class CartOperationResponse(val item: CartItem?)
data class CartItem(
    val id: String,
    val productId: String,
    val quantity: Int,
    val reserved: Any? = false,
    val source: String? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val title: String? = null,
    val price: Double? = null,
    val vendorPrice: Double? = null,
    val image: String? = null,
    val stock: Int = 0
) {
    val isReserved: Boolean
        get() = when (val value = reserved) {
            is Boolean -> value
            is Number -> value.toInt() != 0
            is String -> value.trim().lowercase() in setOf("1", "true", "yes")
            null -> false
            else -> false
        }
}
data class WearableTokenResponse(val token: String)

interface BackendApi {
    @POST("api/auth/login")
    suspend fun login(@Body req: LoginRequest): LoginResponse

    @GET("api/products")
    suspend fun getProducts(): List<Product>

    @POST("api/wearable/pair")
    suspend fun pairWearable(@Body req: PairRequest): PairResponse

    @POST("api/wearable/unpair")
    suspend fun unpairWearable(@Body req: UnpairRequest): UnpairResponse

    @POST("api/cart")
    suspend fun addCartItem(@Body req: CartRequest): AddCartResponse

    @POST("api/cart/{cartItemId}/reserve")
    suspend fun reserveCartItem(@Path("cartItemId") cartItemId: String): CartOperationResponse

    @GET("api/cart")
    suspend fun getCart(): List<CartItem>

    @POST("api/cart/{cartItemId}/unreserve")
    suspend fun unreserveCartItem(@Path("cartItemId") cartItemId: String): CartOperationResponse

    @POST("api/auth/wearable-session")
    suspend fun refreshWearableSession(@Body req: WearableSessionRequest): WearableSessionResponse
}

object BackendApiFactory {
    fun create(context: Context, baseUrl: String = DEFAULT_BASE_URL): BackendApi {
        val prefs = WearableSecurePreferences.get(context)
        val moshi = Moshi.Builder().add(KotlinJsonAdapterFactory()).build()
        val logging = HttpLoggingInterceptor().apply {
            redactHeader("Authorization")
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
        }
        val authInterceptor = Interceptor { chain ->
            val token = prefs.getString("jwt_token", null)
            val requestBuilder = chain.request().newBuilder()
            token?.let { requestBuilder.addHeader("Authorization", "Bearer $it") }
            chain.proceed(requestBuilder.build())
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(logging)
            .addInterceptor(authInterceptor)
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .build()

        val retrofit = Retrofit.Builder()
            .baseUrl(baseUrl)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .client(client)
            .build()

        return retrofit.create(BackendApi::class.java)
    }
}