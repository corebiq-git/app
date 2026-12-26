set -eu
B="$SDK/android-15"
J="$SDK/android-35/android.jar"
mkdir -p classes
java -jar "$SDK/ecj.jar" -proc:none -1.8 -cp "$J" -d classes Main.java
"$B/d8" --min-api 26 --lib "$J" --output . classes/com/corebiq/cmcontactpro/*.class
"$B/aapt2" compile --dir res -o res.zip
"$B/aapt2" link -I "$J" --manifest AndroidManifest.xml -A assets -o base.apk res.zip
zip -q base.apk classes.dex
"$B/zipalign" -f 4 base.apk aligned.apk
test -e test.p12 || keytool -genkeypair -alias test -keystore test.p12 -storepass android -keyalg RSA -validity 10000 -dname "CN=CM Contact Pro Local Test"
"$B/apksigner" sign --ks test.p12 --ks-pass pass:android --out CM-Contact-Pro.apk aligned.apk
"$B/apksigner" verify CM-Contact-Pro.apk
