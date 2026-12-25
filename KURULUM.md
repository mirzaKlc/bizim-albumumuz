# Albüm sitesi – kurulum (bir kerelik, ~15 dakika)

## 1. GitHub hesabı ve depo
1. https://github.com adresinden ücretsiz hesap aç.
2. Sağ üstte **+ → New repository**.
   - İsim: tahmin edilmesi zor bir şey seç, ör. `kucuk-kitabimiz`. Sitenin adresi `https://KULLANICIADIN.github.io/kucuk-kitabimiz/` olacak.
   - **Public** seç. Bu güvenli: fotoğraflar ve yazılar şifreli duruyor, şifre olmadan kimse göremez.
   - **Create repository**.
3. Açılan sayfada **uploading an existing file** linkine tıkla. Bu `album` klasörünün **içindekilerin hepsini** sürükle bırak (klasörün kendisini değil, içindekileri). **Commit changes**.

## 2. Siteyi yayına aç
Depoda **Settings → Pages**: *Branch* olarak `main` ve `/ (root)` seç, **Save**. 1-2 dakika sonra site adresi orada görünür.

## 3. Düzenleme anahtarı (token)
1. GitHub'da sağ üstte profil resmi → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. İsim: `album`. Süre (Expiration): en uzun seçenek ya da *No expiration*.
3. **Repository access → Only select repositories →** albüm deposunu seç.
4. **Permissions → Repository permissions → Contents → Read and write**.
5. **Generate token**. Çıkan `github_pat_...` ile başlayan anahtarı kopyala. Bu anahtar senin şifren gibidir, kimseyle paylaşma.

## 4. Albümü oluştur
1. Telefonda `https://KULLANICIADIN.github.io/DEPOADIN/editor.html` adresini aç.
2. Kullanıcı adını, depo adını ve token'ı gir (bir kere girmen yeterli, telefonda saklanır).
3. **Albüm şifresini belirle.** Sevgilin albümü bu şifreyle açacak. Unutursan albüm açılamaz, bir yere not et.
4. Fotoğraf ekle, yazı/tarih/emoji yaz, Ayarlar'dan başlangıç tarihini ve şarkıyı seç, Harita'dan anılarınızı işaretle.
5. **Kaydet ve yayınla**. 1-2 dakika içinde sitede görünür.

## 5. NFC'ye yaz
1. Telefona **NFC Tools** uygulamasını kur (Android ve iPhone'da ücretsiz).
2. **Yaz → Kayıt ekle → URL/URI** → `https://KULLANICIADIN.github.io/DEPOADIN/`
3. **Yaz**'a bas ve telefonu NFC etiketine yaklaştır.
4. **Etiketi kilitleme** ("Kalıcı olarak kilitle" seçeneğini kullanma). Böylece adres değişirse yeniden yazabilirsin.

Not: Etiket baskı sırasında anahtarlığın içine gömülüyor. İstersen baskıdan önce yaz, ama plastiğin içindeyken de yazılabilir.

## Bilmen gerekenler
- Fotoğraflar ~1600 piksele küçültülüp şifrelenir. Ücretsiz depoda binlerce fotoğrafa yer var.
- Şarkı için ses dosyası (mp3, en fazla 15 MB) ya da YouTube linki kullanılabilir. Tarayıcılar sesi ilk dokunuştan sonra başlatır.
- Şifreyi Ayarlar'dan değiştirebilirsin (eski şifre artık çalışmaz).
- Bilgisayarda denemek için: `node tools/dev-server.mjs` → http://localhost:8080 (bu deneme yerel `data/` klasörüne yazar, onu GitHub'a yükleme).
