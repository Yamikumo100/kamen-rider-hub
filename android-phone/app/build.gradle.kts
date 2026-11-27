import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The laptop's addresses and access key live in local.properties (not in git):
//   mediahub.addresses=192.168.1.101,my-laptop.local
//   mediahub.token=<contents of ~/.config/mediahub/tv-token>
val localProps = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
fun localProp(key: String) = localProps.getProperty(key, "").replace("\\", "").replace("\"", "")

android {
    namespace = "com.myhome.krhub"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.myhome.krhub"
        minSdk = 26
        targetSdk = 34
        versionCode = 4
        buildConfigField("String", "MEDIAHUB_ADDRESSES", "\"${localProp("mediahub.addresses")}\"")
        buildConfigField("String", "MEDIAHUB_TOKEN", "\"${localProp("mediahub.token")}\"")
        versionName = "1.3"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
