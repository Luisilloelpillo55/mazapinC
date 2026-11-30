plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

val debugApiBaseUrl = providers.gradleProperty("mazapinApiBaseUrl")
    .orElse(providers.environmentVariable("MAZAPIN_API_BASE_URL"))
    .getOrElse("http://10.0.2.2:4000/")
    .let { if (it.endsWith("/")) it else "$it/" }
val releaseApiBaseUrl = providers.gradleProperty("mazapinReleaseApiBaseUrl")
    .orElse(providers.environmentVariable("MAZAPIN_RELEASE_API_BASE_URL"))
    .orNull
    ?.trim()

fun String.toBuildConfigLiteral() =
    "\"${replace("\\", "\\\\").replace("\"", "\\\"")}\""

android {
    namespace = "com.mazapin.wear"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.mazapin.wear"
        minSdk = 30
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        buildConfigField(
            "String",
            "MAZAPIN_API_BASE_URL",
            debugApiBaseUrl.toBuildConfigLiteral()
        )
    }

    buildTypes {
        debug {
            manifestPlaceholders["allowCleartextTraffic"] = "true"
        }
        release {
            isMinifyEnabled = false
            manifestPlaceholders["allowCleartextTraffic"] = "false"
            buildConfigField(
                "String",
                "MAZAPIN_API_BASE_URL",
                (releaseApiBaseUrl ?: "").toBuildConfigLiteral()
            )
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    kotlinOptions {
        jvmTarget = "11"
    }

    useLibrary("wear-sdk")

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.7.0"
    }
}

val verifyReleaseApiConfiguration = tasks.register("verifyReleaseApiConfiguration") {
    doLast {
        if (releaseApiBaseUrl.isNullOrBlank() || !releaseApiBaseUrl.startsWith("https://")) {
            throw GradleException(
                "Set MAZAPIN_RELEASE_API_BASE_URL to an HTTPS endpoint before building a release wearable app."
            )
        }
    }
}

tasks.configureEach {
    if (name == "preReleaseBuild") {
        dependsOn(verifyReleaseApiConfiguration)
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-wearable:18.1.0")
    implementation("androidx.compose.material3:material3:1.2.0")
    implementation(libs.play.services.wearable)
    implementation(platform(libs.compose.bom))

    implementation(libs.ui)
    implementation(libs.ui.text)
    implementation("androidx.compose.ui:ui-text:1.7.0")
    implementation(libs.ui.graphics)
    implementation(libs.ui.tooling.preview)
    implementation(libs.compose.material)
    implementation(libs.compose.foundation)
    implementation(libs.wear.tooling.preview)
    implementation(libs.activity.compose)
    implementation(libs.core.splashscreen)

    implementation("androidx.wear.compose:compose-material:1.2.0")
    implementation("androidx.wear.tiles:tiles-material:1.1.0")
    implementation("androidx.wear.tiles:tiles:1.1.0")
    implementation("androidx.wear.tiles:tiles-renderer:1.1.0")

    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    implementation("com.squareup.retrofit2:retrofit:2.9.0")
    implementation("com.squareup.retrofit2:converter-moshi:2.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.11.0")
    implementation("com.squareup.okhttp3:okhttp-sse:4.11.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.11.0")
    implementation("com.squareup.moshi:moshi:1.15.0")
    implementation("com.squareup.moshi:moshi-kotlin:1.15.0")

    implementation("androidx.compose.foundation:foundation:1.7.0")
    implementation(libs.foundation)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.ui.test.junit4)
    debugImplementation(libs.ui.tooling)
    debugImplementation(libs.ui.test.manifest)
}