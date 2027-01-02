# The code is public: real names keep the error reports readable
-dontobfuscate

# The page calls these by name (`src/native.ts`)
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
