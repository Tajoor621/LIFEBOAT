plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    // Display name is Ashore. Package ID stays com.tajoor621.lifeboat so installed apps keep upgrading.
    namespace = "com.tajoor621.lifeboat"
    compileSdk = 35
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    defaultConfig {
        applicationId = "com.tajoor621.lifeboat"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "0.3.0-p2-media-inventory"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    buildTypes {
        // Keep the debug package ID identical to the app's stable application ID.
        // CI's default debug certificate is for testing only; production signing
        // must use a protected, persistent keystore supplied through CI secrets.
        debug {
            isDebuggable = true
        }
        release {
            isMinifyEnabled = false
        }
    }
    lint { abortOnError = true; checkReleaseBuilds = true }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    testImplementation("junit:junit:4.13.2")
}
